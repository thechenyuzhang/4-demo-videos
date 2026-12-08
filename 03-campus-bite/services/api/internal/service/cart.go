package service

import (
	"context"
	"crypto/sha1"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"slices"
	"time"

	"campusbite/api/internal/domain"
	"campusbite/api/internal/realtime"
	"campusbite/api/internal/store"
)

// The cart lives in a Redis hash per student so it follows the user across
// devices and replicas: field = line id, value = JSON cartEntry.
const cartTTL = 7 * 24 * time.Hour

type cartEntry struct {
	DishID     int64            `json:"dish_id"`
	MerchantID int64            `json:"merchant_id"`
	Qty        int              `json:"qty"`
	Options    domain.Selection `json:"options"`
	AddedAt    int64            `json:"added_at"`
}

// CartLine is a priced cart line.
type CartLine struct {
	ID             string           `json:"id"`
	DishID         int64            `json:"dish_id"`
	MerchantID     int64            `json:"merchant_id"`
	Name           string           `json:"name"`
	Image          string           `json:"image"`
	UnitPriceCents int              `json:"unit_price_cents"`
	Qty            int              `json:"qty"`
	Options        domain.Selection `json:"options"`
	OptionsText    string           `json:"options_text"`
	LineTotalCents int              `json:"line_total_cents"`
	SoldOut        bool             `json:"sold_out"`
	Unavailable    bool             `json:"unavailable"`
	AddedAt        int64            `json:"added_at"`
}

// CartGroup is the part of the cart belonging to one shop.
type CartGroup struct {
	MerchantID    int64      `json:"merchant_id"`
	MerchantName  string     `json:"merchant_name"`
	MerchantLogo  string     `json:"merchant_logo"`
	Location      string     `json:"location"`
	IsOpen        bool       `json:"is_open"`
	WaitMinutes   int        `json:"wait_minutes"`
	Lines         []CartLine `json:"lines"`
	Count         int        `json:"count"`
	SubtotalCents int        `json:"subtotal_cents"`
}

// Cart is the full cart grouped by shop.
type Cart struct {
	Groups     []CartGroup `json:"groups"`
	Count      int         `json:"count"`
	TotalCents int         `json:"total_cents"`
}

func cartKey(uid int64) string { return fmt.Sprintf("cb:cart:%d", uid) }

func lineID(dishID int64, optKey string) string {
	h := sha1.Sum([]byte(fmt.Sprintf("%d|%s", dishID, optKey)))
	return hex.EncodeToString(h[:6])
}

// AddToCartInput describes an add-to-cart request.
type AddToCartInput struct {
	DishID  int64            `json:"dish_id"`
	Qty     int              `json:"qty"`
	Options domain.Selection `json:"options"`
}

// AddToCart validates the dish/options and merges the line into the cart.
func (a *App) AddToCart(ctx context.Context, uid int64, in AddToCartInput) (Cart, CartLine, error) {
	if in.Qty <= 0 {
		in.Qty = 1
	}
	if in.Qty > 20 {
		return Cart{}, CartLine{}, userErr(400, "单个菜品最多 20 份")
	}
	dish, err := a.Store.GetDish(ctx, in.DishID)
	if err != nil {
		return Cart{}, CartLine{}, userErr(404, "菜品不存在")
	}
	if dish.IsSoldOut {
		return Cart{}, CartLine{}, userErr(409, "「%s」已售罄", dish.Name)
	}
	sel, _, err := domain.Normalize(dish.Options, in.Options)
	if err != nil {
		return Cart{}, CartLine{}, userErr(400, "%s", err.Error())
	}
	id := lineID(dish.ID, domain.Key(dish.Options, sel))
	key := cartKey(uid)
	entry := cartEntry{DishID: dish.ID, MerchantID: dish.MerchantID, Qty: in.Qty, Options: sel, AddedAt: a.Now().UnixMilli()}
	if raw, err := a.Redis.HGet(ctx, key, id).Bytes(); err == nil {
		var prev cartEntry
		if json.Unmarshal(raw, &prev) == nil {
			entry.Qty = min(prev.Qty+in.Qty, 20)
			entry.AddedAt = prev.AddedAt
		}
	}
	b, _ := json.Marshal(entry)
	pipe := a.Redis.TxPipeline()
	pipe.HSet(ctx, key, id, b)
	pipe.Expire(ctx, key, cartTTL)
	if _, err := pipe.Exec(ctx); err != nil {
		return Cart{}, CartLine{}, err
	}
	cart, err := a.GetCart(ctx, uid)
	if err != nil {
		return cart, CartLine{}, err
	}
	a.publishCart(ctx, uid, cart)
	for _, g := range cart.Groups {
		for _, l := range g.Lines {
			if l.ID == id {
				return cart, l, nil
			}
		}
	}
	return cart, CartLine{}, nil
}

// UpdateCartLine sets the quantity of a line (0 removes it).
func (a *App) UpdateCartLine(ctx context.Context, uid int64, id string, qty int) (Cart, error) {
	key := cartKey(uid)
	if qty <= 0 {
		if err := a.Redis.HDel(ctx, key, id).Err(); err != nil {
			return Cart{}, err
		}
	} else {
		raw, err := a.Redis.HGet(ctx, key, id).Bytes()
		if err != nil {
			return Cart{}, userErr(404, "购物车中没有该菜品")
		}
		var e cartEntry
		if err := json.Unmarshal(raw, &e); err != nil {
			return Cart{}, err
		}
		e.Qty = min(qty, 20)
		b, _ := json.Marshal(e)
		if err := a.Redis.HSet(ctx, key, id, b).Err(); err != nil {
			return Cart{}, err
		}
	}
	cart, err := a.GetCart(ctx, uid)
	if err == nil {
		a.publishCart(ctx, uid, cart)
	}
	return cart, err
}

// ClearCart removes the lines of one merchant (or every line if merchantID == 0).
func (a *App) ClearCart(ctx context.Context, uid, merchantID int64) (Cart, error) {
	entries, err := a.cartEntries(ctx, uid)
	if err != nil {
		return Cart{}, err
	}
	var ids []string
	for id, e := range entries {
		if merchantID == 0 || e.MerchantID == merchantID {
			ids = append(ids, id)
		}
	}
	if len(ids) > 0 {
		if err := a.Redis.HDel(ctx, cartKey(uid), ids...).Err(); err != nil {
			return Cart{}, err
		}
	}
	cart, err := a.GetCart(ctx, uid)
	if err == nil {
		a.publishCart(ctx, uid, cart)
	}
	return cart, err
}

func (a *App) publishCart(ctx context.Context, uid int64, cart Cart) {
	a.Bus.Publish(ctx, realtime.UserTopic(uid), "cart.updated", map[string]any{"count": cart.Count, "total_cents": cart.TotalCents})
}

func (a *App) cartEntries(ctx context.Context, uid int64) (map[string]cartEntry, error) {
	raw, err := a.Redis.HGetAll(ctx, cartKey(uid)).Result()
	if err != nil {
		return nil, err
	}
	out := make(map[string]cartEntry, len(raw))
	for id, v := range raw {
		var e cartEntry
		if json.Unmarshal([]byte(v), &e) == nil {
			out[id] = e
		}
	}
	return out, nil
}

// GetCart loads and prices the cart with the current menu (prices and sold-out
// flags always reflect the merchant's latest edits).
func (a *App) GetCart(ctx context.Context, uid int64) (Cart, error) {
	cart := Cart{Groups: []CartGroup{}}
	entries, err := a.cartEntries(ctx, uid)
	if err != nil {
		return cart, err
	}
	if len(entries) == 0 {
		return cart, nil
	}
	ids := make([]int64, 0, len(entries))
	for _, e := range entries {
		ids = append(ids, e.DishID)
	}
	dishes, err := a.Store.GetDishes(ctx, ids)
	if err != nil {
		return cart, err
	}
	shops, err := a.Shops(ctx)
	if err != nil {
		return cart, err
	}
	shopByID := map[int64]store.Merchant{}
	for _, s := range shops {
		shopByID[s.ID] = s
	}
	groups := map[int64]*CartGroup{}
	var order []int64
	for id, e := range entries {
		d, ok := dishes[e.DishID]
		line := CartLine{ID: id, DishID: e.DishID, MerchantID: e.MerchantID, Qty: e.Qty, Options: e.Options, AddedAt: e.AddedAt}
		if !ok {
			line.Name, line.Unavailable = "已下架菜品", true
		} else {
			sel, delta, err := domain.Normalize(d.Options, e.Options)
			if err != nil {
				sel, delta, _ = domain.Normalize(d.Options, nil)
			}
			line.Name, line.Image, line.Options = d.Name, d.Image, sel
			line.OptionsText = domain.Describe(d.Options, sel)
			line.UnitPriceCents = d.PriceCents + delta
			line.SoldOut = d.IsSoldOut
			if !line.SoldOut {
				line.LineTotalCents = line.UnitPriceCents * line.Qty
			}
		}
		g := groups[e.MerchantID]
		if g == nil {
			s := shopByID[e.MerchantID]
			g = &CartGroup{MerchantID: e.MerchantID, MerchantName: s.Name, MerchantLogo: s.Logo, Location: s.Location, IsOpen: s.IsOpen, WaitMinutes: s.WaitMinutes}
			groups[e.MerchantID] = g
			order = append(order, e.MerchantID)
		}
		g.Lines = append(g.Lines, line)
		if !line.SoldOut && !line.Unavailable {
			g.Count += line.Qty
			g.SubtotalCents += line.LineTotalCents
		}
	}
	for _, mid := range order {
		g := groups[mid]
		slices.SortFunc(g.Lines, func(x, y CartLine) int { return int(x.AddedAt - y.AddedAt) })
		cart.Groups = append(cart.Groups, *g)
		cart.Count += g.Count
		cart.TotalCents += g.SubtotalCents
	}
	slices.SortFunc(cart.Groups, func(x, y CartGroup) int {
		return int(y.Lines[len(y.Lines)-1].AddedAt - x.Lines[len(x.Lines)-1].AddedAt)
	})
	return cart, nil
}
