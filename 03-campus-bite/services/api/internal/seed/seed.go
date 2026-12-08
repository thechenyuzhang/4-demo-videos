// Package seed loads the deterministic demo dataset: six campus merchants,
// sixty dishes, students, coupons and two weeks of order history.
package seed

import (
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	"log/slog"
	"math/rand/v2"
	"slices"
	"sort"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/redis/go-redis/v9"

	"campusbite/api/internal/auth"
	"campusbite/api/internal/domain"
	"campusbite/api/internal/store"
)

//go:embed catalog.json
var catalogJSON []byte

// Demo credentials (local demo data only).
const (
	StudentUsername  = "2023010001"
	StudentPassword  = "campus123"
	MerchantPassword = "merchant123"
)

// Catalog mirrors catalog.json.
type Catalog struct {
	Merchants []CatalogMerchant `json:"merchants"`
	Banners   []CatalogBanner   `json:"home_banners"`
}

// CatalogMerchant is a merchant definition.
type CatalogMerchant struct {
	Slug           string            `json:"slug"`
	Name           string            `json:"name"`
	Category       string            `json:"category"`
	Letter         string            `json:"letter"`
	Logo           string            `json:"logo"`
	Location       string            `json:"location"`
	Description    string            `json:"description"`
	Notice         string            `json:"notice"`
	Tags           []string          `json:"tags"`
	DistanceM      int               `json:"distance_m"`
	OpenTime       string            `json:"open_time"`
	CloseTime      string            `json:"close_time"`
	PrepCapacity   int               `json:"prep_capacity"`
	AvgPrepMinutes int               `json:"avg_prep_minutes"`
	DailyOrders    int               `json:"daily_orders"`
	BannerPrompt   string            `json:"banner_prompt"`
	Categories     []CatalogCategory `json:"categories"`
}

// CatalogCategory is a menu category definition.
type CatalogCategory struct {
	Name   string        `json:"name"`
	Icon   string        `json:"icon"`
	Dishes []CatalogDish `json:"dishes"`
}

// CatalogDish is a dish definition.
type CatalogDish struct {
	Slug    string   `json:"slug"`
	Name    string   `json:"name"`
	Desc    string   `json:"desc"`
	Price   float64  `json:"price"`
	Orig    float64  `json:"orig"`
	Spicy   int      `json:"spicy"`
	Cal     int      `json:"cal"`
	Tags    []string `json:"tags"`
	Options []string `json:"options"`
	Prompt  string   `json:"prompt"`
}

// CatalogBanner is a home banner definition.
type CatalogBanner struct {
	Slug     string `json:"slug"`
	Title    string `json:"title"`
	Subtitle string `json:"subtitle"`
	Action   string `json:"action"`
	Merchant string `json:"merchant"`
	Prompt   string `json:"prompt"`
}

// LoadCatalog parses the embedded catalog.
func LoadCatalog() (Catalog, error) {
	var c Catalog
	err := json.Unmarshal(catalogJSON, &c)
	return c, err
}

// DishImage / ShopBanner / HomeBanner return the asset paths for generated images.
func DishImage(slug string) string  { return "/assets/images/dishes/" + slug + ".webp" }
func ShopBanner(slug string) string { return "/assets/images/shops/" + slug + ".webp" }
func HomeBanner(slug string) string { return "/assets/images/banners/" + slug + ".webp" }

type dishRow struct {
	id, merchantID int64
	slug, name     string
	image          string
	price          int
	options        []domain.OptionGroup
	weight         int
}

type orderRow struct {
	id                                                      int64
	orderNo                                                 string
	userID, merchantID                                      int64
	status                                                  domain.OrderStatus
	subtotal, discount, total                               int
	payment                                                 string
	pickupCode                                              string
	note                                                    string
	items                                                   []itemRow
	created                                                 time.Time
	accepted, preparing, ready, completed, rejected, cancel *time.Time
	eta                                                     *time.Time
	reason                                                  string
	refunded                                                int
	review                                                  *reviewRow
}

type itemRow struct {
	dishID      int64
	name, image string
	unit, qty   int
	options     domain.Selection
	optionsText string
}

type reviewRow struct {
	rating  int
	tags    []string
	content string
	reply   string
	replied *time.Time
	created time.Time
}

// Reset wipes every table and Redis key of CampusBite and reloads the demo data.
func Reset(ctx context.Context, pool *pgxpool.Pool, rdb *redis.Client, log *slog.Logger, now time.Time) error {
	start := time.Now()
	cat, err := LoadCatalog()
	if err != nil {
		return fmt.Errorf("seed: catalog: %w", err)
	}
	studentHash, err := auth.HashPassword(StudentPassword)
	if err != nil {
		return err
	}
	merchantHash, err := auth.HashPassword(MerchantPassword)
	if err != nil {
		return err
	}
	g := &generator{rng: rand.New(rand.NewPCG(20260901, 42)), now: now, today: store.StartOfDay(now), cat: cat}

	err = pgx.BeginFunc(ctx, pool, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `TRUNCATE wallet_txns, favorites, reviews, order_events, order_items, user_coupons, orders, coupons, banners, dishes, menu_categories, users, merchants RESTART IDENTITY CASCADE`); err != nil {
			return err
		}
		if err := g.insertCatalog(ctx, tx); err != nil {
			return err
		}
		if err := g.insertUsers(ctx, tx, studentHash, merchantHash); err != nil {
			return err
		}
		if err := g.insertCoupons(ctx, tx); err != nil {
			return err
		}
		g.generateHistory()
		g.generateMainStudent()
		g.generateActive()
		if err := g.insertOrders(ctx, tx); err != nil {
			return err
		}
		return g.aggregates(ctx, tx)
	})
	if err != nil {
		return fmt.Errorf("seed: %w", err)
	}
	if err := flushRedis(ctx, rdb); err != nil {
		log.Warn("seed: redis flush failed", "err", err)
	}
	log.Info("seed: demo data loaded", "merchants", len(cat.Merchants), "dishes", len(g.dishes), "orders", len(g.orders), "duration", time.Since(start))
	return nil
}

func flushRedis(ctx context.Context, rdb *redis.Client) error {
	iter := rdb.Scan(ctx, 0, "cb:*", 500).Iterator()
	var keys []string
	for iter.Next(ctx) {
		keys = append(keys, iter.Val())
		if len(keys) >= 500 {
			if err := rdb.Del(ctx, keys...).Err(); err != nil {
				return err
			}
			keys = keys[:0]
		}
	}
	if err := iter.Err(); err != nil {
		return err
	}
	if len(keys) > 0 {
		return rdb.Del(ctx, keys...).Err()
	}
	return nil
}

type generator struct {
	rng       *rand.Rand
	now       time.Time
	today     time.Time
	cat       Catalog
	merchants []CatalogMerchant
	mIDs      map[string]int64
	dishes    []dishRow
	byMerch   map[int64][]dishRow
	students  []int64
	mainID    int64
	orders    []*orderRow
	couponIDs map[string]int64
}

func (g *generator) insertCatalog(ctx context.Context, tx pgx.Tx) error {
	g.mIDs = map[string]int64{}
	g.byMerch = map[int64][]dishRow{}
	for i, m := range g.cat.Merchants {
		var id int64
		err := tx.QueryRow(ctx, `INSERT INTO merchants (slug, name, category, letter, location, description, notice, banner, logo, tags, distance_m,
				open_time, close_time, is_open, prep_capacity, avg_prep_minutes, sort)
			VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,true,$14,$15,$16) RETURNING id`,
			m.Slug, m.Name, m.Category, m.Letter, m.Location, m.Description, m.Notice, ShopBanner(m.Slug), m.Logo, m.Tags, m.DistanceM,
			m.OpenTime, m.CloseTime, m.PrepCapacity, m.AvgPrepMinutes, i).Scan(&id)
		if err != nil {
			return err
		}
		g.mIDs[m.Slug] = id
		g.merchants = append(g.merchants, m)
		sortIdx := 0
		for ci, c := range m.Categories {
			var cid int64
			if err := tx.QueryRow(ctx, `INSERT INTO menu_categories (merchant_id, name, icon, sort) VALUES ($1,$2,$3,$4) RETURNING id`, id, c.Name, c.Icon, ci).Scan(&cid); err != nil {
				return err
			}
			for _, d := range c.Dishes {
				var groups []domain.OptionGroup
				for _, p := range d.Options {
					grp, ok := optionPresets[p]
					if !ok {
						return fmt.Errorf("unknown option preset %q", p)
					}
					groups = append(groups, grp)
				}
				if groups == nil {
					groups = []domain.OptionGroup{}
				}
				opts, _ := json.Marshal(groups)
				tags := slices.Clone(d.Tags)
				if m.Category == "halal" {
					tags = append(tags, "清真")
				}
				var orig *int
				if d.Orig > 0 {
					o := int(d.Orig * 100)
					orig = &o
				}
				var did int64
				err := tx.QueryRow(ctx, `INSERT INTO dishes (merchant_id, category_id, slug, name, description, price_cents, original_price_cents, image, tags, spicy, calories, options, sort)
					VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
					id, cid, d.Slug, d.Name, d.Desc, int(d.Price*100), orig, DishImage(d.Slug), tags, d.Spicy, d.Cal, opts, sortIdx).Scan(&did)
				if err != nil {
					return err
				}
				sortIdx++
				w := 2
				if slices.Contains(d.Tags, "招牌") {
					w = 6
				}
				if slices.Contains(d.Tags, "小菜") || slices.Contains(d.Tags, "饮品") {
					w = 1
				}
				row := dishRow{id: did, merchantID: id, slug: d.Slug, name: d.Name, image: DishImage(d.Slug), price: int(d.Price * 100), options: groups, weight: w}
				g.dishes = append(g.dishes, row)
				g.byMerch[id] = append(g.byMerch[id], row)
			}
		}
	}
	for i, b := range g.cat.Banners {
		var mid *int64
		if b.Merchant != "" {
			v := g.mIDs[b.Merchant]
			mid = &v
		}
		if _, err := tx.Exec(ctx, `INSERT INTO banners (title, subtitle, image, merchant_id, action, sort) VALUES ($1,$2,$3,$4,$5,$6)`,
			b.Title, b.Subtitle, HomeBanner(b.Slug), mid, b.Action, i); err != nil {
			return err
		}
	}
	return nil
}

func (g *generator) insertUsers(ctx context.Context, tx pgx.Tx, studentHash, merchantHash string) error {
	if err := tx.QueryRow(ctx, `INSERT INTO users (role, username, password_hash, name, avatar, college, balance_cents, created_at)
		VALUES ('student', $1, $2, '林小满', '🐼', '计算机学院 · 2023 级', 8650, $3) RETURNING id`,
		StudentUsername, studentHash, g.today.AddDate(0, -3, 0)).Scan(&g.mainID); err != nil {
		return err
	}
	for i, s := range students {
		var id int64
		if err := tx.QueryRow(ctx, `INSERT INTO users (role, username, password_hash, name, avatar, college, balance_cents)
			VALUES ('student', $1, $2, $3, $4, $5, $6) RETURNING id`,
			fmt.Sprintf("20230100%02d", i+2), studentHash, s.name, s.avatar, s.college, 3000+g.rng.IntN(20000)).Scan(&id); err != nil {
			return err
		}
		g.students = append(g.students, id)
	}
	for _, m := range g.merchants {
		if _, err := tx.Exec(ctx, `INSERT INTO users (role, username, password_hash, name, avatar, merchant_id) VALUES ('merchant', $1, $2, $3, $4, $5)`,
			m.Slug, merchantHash, merchantStaff[m.Slug], m.Logo, g.mIDs[m.Slug]); err != nil {
			return err
		}
	}
	for _, slug := range []string{"mianshi", "siplab", "greenbowl"} {
		if _, err := tx.Exec(ctx, `INSERT INTO favorites (user_id, merchant_id) VALUES ($1, $2)`, g.mainID, g.mIDs[slug]); err != nil {
			return err
		}
	}
	return nil
}

func (g *generator) insertCoupons(ctx context.Context, tx pgx.Tx) error {
	type coupon struct {
		key, title, desc string
		discount, min    int
		merchant         string
		days             int
		used             bool
	}
	coupons := []coupon{
		{"newbie", "新人立减券", "全场通用 · 满 15 可用", 500, 1500, "", 30, false},
		{"lunch", "午餐红包", "全场通用 · 满 12 可用", 300, 1200, "", 7, false},
		{"big", "满 30 减 8", "全场通用 · 和室友拼单更划算", 800, 3000, "", 14, false},
		{"sip", "Sip Lab 饮品券", "仅限茶咖小站 · 满 12 可用", 400, 1200, "siplab", 10, false},
		{"night", "夜宵专享券", "仅限深夜食堂 · 满 25 可用", 600, 2500, "shenye", 10, false},
		{"old", "周末加餐券", "全场通用 · 满 20 可用", 400, 2000, "", 20, true},
	}
	g.couponIDs = map[string]int64{}
	for _, c := range coupons {
		var mid *int64
		if c.merchant != "" {
			v := g.mIDs[c.merchant]
			mid = &v
		}
		var id int64
		if err := tx.QueryRow(ctx, `INSERT INTO coupons (title, description, discount_cents, min_spend_cents, merchant_id, valid_until)
			VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`, c.title, c.desc, c.discount, c.min, mid, g.today.AddDate(0, 0, c.days+1)).Scan(&id); err != nil {
			return err
		}
		var usedAt *time.Time
		if c.used {
			t := g.today.AddDate(0, 0, -6).Add(15 * time.Hour)
			usedAt = &t
		}
		if _, err := tx.Exec(ctx, `INSERT INTO user_coupons (user_id, coupon_id, used_at, created_at) VALUES ($1,$2,$3,$4)`,
			g.mainID, id, usedAt, g.today.AddDate(0, 0, -10)); err != nil {
			return err
		}
		g.couponIDs[c.key] = id
	}
	return nil
}

var hourWeights = map[string]map[int]int{
	"canteen": {10: 2, 11: 14, 12: 18, 13: 8, 14: 2, 16: 2, 17: 12, 18: 14, 19: 6, 20: 2},
	"noodles": {7: 8, 8: 6, 9: 2, 10: 2, 11: 12, 12: 16, 13: 6, 17: 10, 18: 12, 19: 6, 20: 3},
	"halal":   {7: 2, 8: 2, 11: 12, 12: 16, 13: 6, 17: 10, 18: 12, 19: 5, 20: 2},
	"light":   {8: 2, 9: 2, 11: 12, 12: 14, 13: 8, 14: 3, 16: 2, 17: 8, 18: 9, 19: 4, 20: 2},
	"drinks":  {8: 4, 9: 6, 10: 6, 11: 5, 12: 6, 13: 8, 14: 12, 15: 12, 16: 10, 17: 6, 18: 5, 19: 6, 20: 7, 21: 6, 22: 2},
	"bbq":     {11: 2, 12: 3, 13: 2, 17: 3, 18: 6, 19: 8, 20: 10, 21: 14, 22: 16, 23: 12},
}

var notes = []string{"不要香菜", "多放辣", "米饭少一点", "到了我自己来拿", "不要葱", "麻烦快一点，赶课", "少油少盐"}

func (g *generator) pickHour(category string) int {
	weights := hourWeights[category]
	hours := make([]int, 0, len(weights))
	total := 0
	for h, w := range weights {
		hours = append(hours, h)
		total += w
	}
	sort.Ints(hours)
	r := g.rng.IntN(total)
	for _, h := range hours {
		r -= weights[h]
		if r < 0 {
			return h
		}
	}
	return hours[len(hours)-1]
}

func (g *generator) pickDish(mid int64) dishRow {
	list := g.byMerch[mid]
	total := 0
	for _, d := range list {
		total += d.weight
	}
	r := g.rng.IntN(total)
	for _, d := range list {
		r -= d.weight
		if r < 0 {
			return d
		}
	}
	return list[0]
}

func (g *generator) randomOptions(groups []domain.OptionGroup) domain.Selection {
	sel := domain.Selection{}
	for _, grp := range groups {
		switch grp.Type {
		case "single":
			if g.rng.IntN(10) < 6 {
				continue // default
			}
			sel[grp.Name] = []string{grp.Choices[g.rng.IntN(len(grp.Choices))].Name}
		case "multi":
			if g.rng.IntN(4) == 0 {
				sel[grp.Name] = []string{grp.Choices[g.rng.IntN(len(grp.Choices))].Name}
			}
		}
	}
	return sel
}

func (g *generator) item(d dishRow, qty int, sel domain.Selection) itemRow {
	norm, delta, err := domain.Normalize(d.options, sel)
	if err != nil {
		norm, delta, _ = domain.Normalize(d.options, nil)
	}
	return itemRow{dishID: d.id, name: d.name, image: d.image, unit: d.price + delta, qty: qty, options: norm, optionsText: domain.Describe(d.options, norm)}
}

func (g *generator) randomItems(m CatalogMerchant, mid int64) []itemRow {
	n := 1
	if g.rng.IntN(10) < 3 {
		n = 2
	}
	var items []itemRow
	seen := map[int64]bool{}
	for len(items) < n {
		d := g.pickDish(mid)
		if seen[d.id] {
			continue
		}
		seen[d.id] = true
		qty := 1
		if g.rng.IntN(10) == 0 || (m.Category == "bbq" && g.rng.IntN(3) == 0) {
			qty = 2
		}
		items = append(items, g.item(d, qty, g.randomOptions(d.options)))
	}
	return items
}

func dur(minSec, maxSec int, rng *rand.Rand) time.Duration {
	return time.Duration(minSec+rng.IntN(maxSec-minSec+1)) * time.Second
}

func tp(t time.Time) *time.Time { return &t }

func (g *generator) price(o *orderRow) {
	o.subtotal = 0
	for _, it := range o.items {
		o.subtotal += it.unit * it.qty
	}
	o.total, o.discount = domain.Total(o.subtotal, o.discount)
}

func (g *generator) lifecycle(o *orderRow, prep int) {
	acc := o.created.Add(dur(20, 120, g.rng))
	pre := acc.Add(dur(30, 150, g.rng))
	rdy := pre.Add(time.Duration(float64(prep)*(0.7+g.rng.Float64()*0.7)*60) * time.Second)
	cmp := rdy.Add(dur(60, 720, g.rng))
	o.accepted, o.preparing, o.ready, o.completed = &acc, &pre, &rdy, &cmp
	o.eta = tp(rdy.Add(dur(-90, 120, g.rng)))
}

func (g *generator) generateHistory() {
	for d := -13; d <= 0; d++ {
		day := g.today.AddDate(0, 0, d)
		factor := 1.0
		if wd := day.Weekday(); wd == time.Saturday || wd == time.Sunday {
			factor = 0.75
		}
		for _, m := range g.merchants {
			mid := g.mIDs[m.Slug]
			n := int(float64(m.DailyOrders) * factor * (0.85 + g.rng.Float64()*0.3))
			for i := 0; i < n; i++ {
				h := g.pickHour(m.Category)
				created := day.Add(time.Duration(h)*time.Hour + dur(0, 3599, g.rng))
				if created.After(g.now.Add(-45 * time.Minute)) {
					continue
				}
				o := &orderRow{userID: g.students[g.rng.IntN(len(g.students))], merchantID: mid, created: created, items: g.randomItems(m, mid)}
				o.payment = "qr"
				if g.rng.IntN(100) < 58 {
					o.payment = "campus_card"
				}
				if g.rng.IntN(100) < 6 {
					o.note = notes[g.rng.IntN(len(notes))]
				}
				g.price(o)
				if o.subtotal >= 1500 && g.rng.IntN(10) == 0 {
					o.discount = 300
					g.price(o)
				}
				switch r := g.rng.IntN(1000); {
				case r < 35:
					o.status = domain.StatusRejected
					o.rejected = tp(created.Add(dur(30, 180, g.rng)))
					o.reason = rejectReasons[g.rng.IntN(len(rejectReasons))]
					o.refunded = o.total
				case r < 60:
					o.status = domain.StatusCancelled
					o.cancel = tp(created.Add(dur(20, 100, g.rng)))
					o.reason = "同学主动取消"
					o.refunded = o.total
				default:
					o.status = domain.StatusCompleted
					g.lifecycle(o, m.AvgPrepMinutes)
					if g.rng.IntN(100) < 28 {
						o.review = g.randomReview(m.Category, *o.completed)
					}
				}
				g.orders = append(g.orders, o)
			}
		}
	}
}

func (g *generator) randomReview(category string, completed time.Time) *reviewRow {
	r := &reviewRow{created: completed.Add(dur(600, 6*3600, g.rng))}
	if r.created.After(g.now) {
		r.created = g.now.Add(-time.Duration(g.rng.IntN(20)+1) * time.Minute)
	}
	switch x := g.rng.IntN(1000); {
	case x < 730:
		r.rating = 5
	case x < 935:
		r.rating = 4
	case x < 980:
		r.rating = 3
	case x < 994:
		r.rating = 2
	default:
		r.rating = 1
	}
	pick := func(pool []string, n int) []string {
		out := []string{}
		for len(out) < n {
			t := pool[g.rng.IntN(len(pool))]
			if !slices.Contains(out, t) {
				out = append(out, t)
			}
		}
		return out
	}
	texts := reviewTexts[category]
	switch {
	case r.rating >= 4:
		r.tags = pick(positiveTags, 1+g.rng.IntN(3))
		r.content = texts[g.rng.IntN(len(texts))]
	case r.rating == 3:
		r.tags = append(pick(positiveTags, 1), pick(negativeTags, 1)...)
		r.content = []string{"味道还可以，就是高峰期等得有点久", "分量够，今天稍微偏咸了", "中规中矩，希望出餐再快一点"}[g.rng.IntN(3)]
	default:
		r.tags = pick(negativeTags, 1+g.rng.IntN(2))
		r.content = []string{"等了快半小时，饭都有点凉了", "今天偏油偏咸，和平时不太一样", "高峰期出餐太慢了，希望改进"}[g.rng.IntN(3)]
	}
	if g.rng.IntN(5) == 0 {
		r.content = ""
	}
	if r.created.Before(g.now.Add(-36*time.Hour)) && g.rng.IntN(10) < 7 {
		r.reply = replyTexts[g.rng.IntN(len(replyTexts))]
		r.replied = tp(r.created.Add(dur(3600, 20*3600, g.rng)))
	}
	return r
}

func (g *generator) dishBySlug(slug string) dishRow {
	for _, d := range g.dishes {
		if d.slug == slug {
			return d
		}
	}
	panic("seed: unknown dish " + slug)
}

func (g *generator) merchantBySlug(slug string) CatalogMerchant {
	for _, m := range g.merchants {
		if m.Slug == slug {
			return m
		}
	}
	panic("seed: unknown merchant " + slug)
}

// generateMainStudent creates 林小满's personal order history.
func (g *generator) generateMainStudent() {
	type line struct {
		slug string
		qty  int
		sel  domain.Selection
	}
	type plan struct {
		day      int
		at       string
		merchant string
		lines    []line
		status   domain.OrderStatus
		payment  string
		rating   int
		tags     []string
		text     string
		reply    string
	}
	plans := []plan{
		{-9, "12:05", "mianshi", []line{{"lanzhou-lamian", 1, domain.Selection{"加料": {"加卤蛋"}}}}, domain.StatusCompleted, "campus_card", 5, []string{"味道赞", "出餐快"}, "汤头清鲜，面很劲道，早上第一碗刚出锅！", "谢谢小满同学～汤底每天凌晨熬，欢迎常来！"},
		{-8, "18:20", "chuanxiang", []line{{"gongbao-jiding", 1, nil}, {"suanla-tudousi", 1, nil}}, domain.StatusCompleted, "campus_card", 4, []string{"分量足"}, "宫保鸡丁很下饭，土豆丝有点酸了", ""},
		{-6, "15:10", "siplab", []line{{"shengye-natie", 1, domain.Selection{"温度": {"冰"}}}, {"zhenzhu-naicha", 1, domain.Selection{"甜度": {"三分糖"}}}}, domain.StatusCompleted, "qr", 5, []string{"味道赞", "包装好"}, "生椰拿铁是自习续命水 ☕", "续命水管够！下次自带杯立减 1 元哦～"},
		{-5, "12:15", "greenbowl", []line{{"niuyouguo-jixiong", 1, domain.Selection{"酱汁": {"低脂酸奶酱"}}}}, domain.StatusCompleted, "campus_card", 5, []string{"食材新鲜", "出餐快"}, "鸡胸不柴，酸奶酱很清爽", ""},
		{-4, "22:30", "shenye", []line{{"yangrouchuan", 2, nil}, {"suanmeitang", 1, nil}}, domain.StatusCompleted, "campus_card", 5, []string{"味道赞", "性价比高"}, "赶 DDL 的深夜快乐，羊肉串很香", "熬夜辣么辛苦，烤串管够！"},
		{-3, "12:20", "qingzhen", []line{{"dapanji-banmian", 1, nil}}, domain.StatusCompleted, "qr", 4, []string{"分量足", "辣度刚好"}, "大盘鸡分量很足，两个人吃都够", ""},
		{-2, "11:58", "chuanxiang", []line{{"mala-xiangguo", 1, nil}}, domain.StatusRejected, "campus_card", 0, nil, "", ""},
		{-1, "12:10", "mianshi", []line{{"hongshao-niuroumian", 1, domain.Selection{"加料": {"加牛肉"}}}}, domain.StatusCompleted, "campus_card", 0, nil, "", ""},
		{-1, "15:30", "siplab", []line{{"yangzhi-ganlu", 1, nil}}, domain.StatusCompleted, "qr", 0, nil, "", ""},
	}
	for _, p := range plans {
		m := g.merchantBySlug(p.merchant)
		t, _ := time.ParseInLocation("15:04", p.at, g.now.Location())
		created := g.today.AddDate(0, 0, p.day).Add(time.Duration(t.Hour())*time.Hour + time.Duration(t.Minute())*time.Minute + 17*time.Second)
		o := &orderRow{userID: g.mainID, merchantID: g.mIDs[p.merchant], created: created, payment: p.payment, status: p.status}
		for _, l := range p.lines {
			o.items = append(o.items, g.item(g.dishBySlug(l.slug), l.qty, l.sel))
		}
		g.price(o)
		switch p.status {
		case domain.StatusRejected:
			o.rejected = tp(created.Add(70 * time.Second))
			o.reason = "食材已售完"
			o.refunded = o.total
		default:
			g.lifecycle(o, m.AvgPrepMinutes)
			if p.rating > 0 {
				r := &reviewRow{rating: p.rating, tags: p.tags, content: p.text, created: o.completed.Add(40 * time.Minute), reply: p.reply}
				if p.reply != "" {
					r.replied = tp(r.created.Add(3 * time.Hour))
				}
				o.review = r
			}
		}
		g.orders = append(g.orders, o)
	}
}

// generateActive puts a realistic set of in-flight orders on every kitchen so
// the merchant board and wait badges are alive right after a reset.
func (g *generator) generateActive() {
	type active struct {
		merchant string
		status   domain.OrderStatus
		ago      int // minutes since created
	}
	plan := []active{
		{"chuanxiang", domain.StatusReady, 16}, {"chuanxiang", domain.StatusPreparing, 10}, {"chuanxiang", domain.StatusPreparing, 8},
		{"chuanxiang", domain.StatusAccepted, 5}, {"chuanxiang", domain.StatusPlaced, 2},
		{"mianshi", domain.StatusPreparing, 4}, {"mianshi", domain.StatusPlaced, 1},
		{"qingzhen", domain.StatusReady, 12}, {"qingzhen", domain.StatusPreparing, 9}, {"qingzhen", domain.StatusPreparing, 7},
		{"qingzhen", domain.StatusAccepted, 6}, {"qingzhen", domain.StatusAccepted, 5}, {"qingzhen", domain.StatusPlaced, 3}, {"qingzhen", domain.StatusPlaced, 2},
		{"greenbowl", domain.StatusReady, 6},
		{"siplab", domain.StatusPreparing, 3}, {"siplab", domain.StatusPreparing, 3}, {"siplab", domain.StatusAccepted, 2},
		{"siplab", domain.StatusPlaced, 1}, {"siplab", domain.StatusPlaced, 1},
		{"shenye", domain.StatusPlaced, 3},
	}
	for i, a := range plan {
		m := g.merchantBySlug(a.merchant)
		mid := g.mIDs[a.merchant]
		created := g.now.Add(-time.Duration(a.ago)*time.Minute - time.Duration(i*7)*time.Second)
		o := &orderRow{userID: g.students[(i*7)%len(g.students)], merchantID: mid, created: created, status: a.status, items: g.randomItems(m, mid)}
		o.payment = []string{"campus_card", "qr"}[i%2]
		g.price(o)
		switch a.status {
		case domain.StatusAccepted:
			o.accepted = tp(created.Add(40 * time.Second))
		case domain.StatusPreparing:
			o.accepted = tp(created.Add(40 * time.Second))
			o.preparing = tp(created.Add(time.Duration(a.ago*60/2) * time.Second))
		case domain.StatusReady:
			o.accepted = tp(created.Add(40 * time.Second))
			o.preparing = tp(created.Add(2 * time.Minute))
			o.ready = tp(g.now.Add(-time.Duration(2+i%3) * time.Minute))
			o.eta = o.ready
		}
		g.orders = append(g.orders, o)
	}
	// ETAs for orders still in the kitchen, using the same rule as the API.
	for _, m := range g.merchants {
		mid := g.mIDs[m.Slug]
		var q []*orderRow
		for _, o := range g.orders {
			if o.merchantID == mid && slices.Contains(domain.KitchenStatuses, o.status) {
				q = append(q, o)
			}
		}
		sort.SliceStable(q, func(i, j int) bool {
			pi, pj := q[i].status == domain.StatusPreparing, q[j].status == domain.StatusPreparing
			if pi != pj {
				return pi
			}
			return q[i].created.Before(q[j].created)
		})
		k := domain.Kitchen{Capacity: m.PrepCapacity, AvgPrepMinutes: m.AvgPrepMinutes}
		for i, o := range q {
			items := 0
			for _, it := range o.items {
				items += it.qty
			}
			o.eta = tp(k.EstimateReady(g.now, o.status, i, items, o.preparing, nil))
		}
	}
}

func (g *generator) insertOrders(ctx context.Context, tx pgx.Tx) error {
	sort.SliceStable(g.orders, func(i, j int) bool { return g.orders[i].created.Before(g.orders[j].created) })
	letters := map[int64]string{}
	for _, m := range g.merchants {
		letters[g.mIDs[m.Slug]] = m.Letter
	}
	daily := map[string]int{}
	for i, o := range g.orders {
		o.id = int64(i + 1)
		o.orderNo = fmt.Sprintf("CB%s%06d", o.created.Format("060102"), 100000+i*37%900000)
		key := fmt.Sprintf("%d-%s", o.merchantID, o.created.Format("20060102"))
		o.pickupCode = fmt.Sprintf("%s%03d", letters[o.merchantID], 101+daily[key])
		daily[key]++
	}

	var orderRows, itemRows, eventRows, reviewRows, walletRows [][]any
	for _, o := range g.orders {
		count := 0
		for _, it := range o.items {
			count += it.qty
			opts, _ := json.Marshal(it.options)
			itemRows = append(itemRows, []any{o.id, it.dishID, it.name, it.image, it.unit, it.qty, opts, it.optionsText})
		}
		updated := o.created
		for _, t := range []*time.Time{o.accepted, o.preparing, o.ready, o.completed, o.rejected, o.cancel} {
			if t != nil && t.After(updated) {
				updated = *t
			}
		}
		orderRows = append(orderRows, []any{o.id, o.orderNo, o.userID, o.merchantID, string(o.status), o.subtotal, o.discount, o.total, o.payment,
			o.created, o.pickupCode, o.note, count, o.eta, o.accepted, o.preparing, o.ready, o.completed, o.rejected, o.cancel, o.reason,
			o.refunded, o.created, updated})

		payNote := "扫码支付成功"
		if o.payment == "campus_card" {
			payNote = "校园卡支付成功"
		}
		eventRows = append(eventRows, []any{o.id, "placed", payNote, o.created})
		add := func(t *time.Time, st domain.OrderStatus, note string) {
			if t != nil {
				eventRows = append(eventRows, []any{o.id, string(st), note, *t})
			}
		}
		add(o.accepted, domain.StatusAccepted, "商家已接单，马上为你准备")
		add(o.preparing, domain.StatusPreparing, "后厨正在制作")
		add(o.ready, domain.StatusReady, "餐品已出餐，请凭取餐码取餐")
		add(o.completed, domain.StatusCompleted, "已取餐，祝你用餐愉快")
		refundNote := "款项已原路退回"
		if o.payment == "campus_card" {
			refundNote = "已退回校园卡"
		}
		add(o.rejected, domain.StatusRejected, o.reason+" · "+refundNote)
		add(o.cancel, domain.StatusCancelled, o.reason+" · "+refundNote)

		if r := o.review; r != nil {
			tags := r.tags
			if tags == nil {
				tags = []string{}
			}
			reviewRows = append(reviewRows, []any{o.id, o.userID, o.merchantID, r.rating, tags, r.content, r.reply, r.replied, r.created})
		}
		if o.userID == g.mainID && o.payment == "campus_card" {
			name := ""
			for _, m := range g.merchants {
				if g.mIDs[m.Slug] == o.merchantID {
					name = m.Name
				}
			}
			walletRows = append(walletRows, []any{o.userID, -o.total, "pay", o.id, name, o.created})
			if o.refunded > 0 {
				walletRows = append(walletRows, []any{o.userID, o.refunded, "refund", o.id, name + " 退款", *o.rejected})
			}
		}
	}
	// One top-up that makes the ledger reconcile with the seeded balance (¥86.50).
	net := 0
	for _, r := range walletRows {
		net += r[1].(int)
	}
	walletRows = append(walletRows, []any{g.mainID, 8650 - net, "topup", nil, "校园卡充值", g.today.AddDate(0, 0, -12).Add(9 * time.Hour)})

	copies := []struct {
		table string
		cols  []string
		rows  [][]any
	}{
		{"orders", []string{"id", "order_no", "user_id", "merchant_id", "status", "subtotal_cents", "discount_cents", "total_cents", "payment_method",
			"paid_at", "pickup_code", "note", "item_count", "estimated_ready_at", "accepted_at", "preparing_at", "ready_at", "completed_at",
			"rejected_at", "cancelled_at", "reject_reason", "refunded_cents", "created_at", "updated_at"}, orderRows},
		{"order_items", []string{"order_id", "dish_id", "name", "image", "unit_price_cents", "qty", "options", "options_text"}, itemRows},
		{"order_events", []string{"order_id", "status", "note", "created_at"}, eventRows},
		{"reviews", []string{"order_id", "user_id", "merchant_id", "rating", "tags", "content", "reply", "replied_at", "created_at"}, reviewRows},
		{"wallet_txns", []string{"user_id", "amount_cents", "kind", "order_id", "title", "created_at"}, walletRows},
	}
	for _, c := range copies {
		if _, err := tx.CopyFrom(ctx, pgx.Identifier{c.table}, c.cols, pgx.CopyFromRows(c.rows)); err != nil {
			return fmt.Errorf("copy %s: %w", c.table, err)
		}
	}
	_, err := tx.Exec(ctx, `SELECT setval('orders_id_seq', (SELECT max(id) FROM orders))`)
	return err
}

func (g *generator) aggregates(ctx context.Context, tx pgx.Tx) error {
	stmts := []string{
		`UPDATE dishes d SET monthly_sales = COALESCE(s.qty, 0) * 30 / 14 + 20
		   FROM (SELECT oi.dish_id, sum(oi.qty) AS qty FROM order_items oi JOIN orders o ON o.id = oi.order_id
		         WHERE o.status = 'completed' GROUP BY oi.dish_id) s WHERE s.dish_id = d.id`,
		`UPDATE merchants m SET monthly_sales = s.n * 30 / 14 + 80
		   FROM (SELECT merchant_id, count(*) AS n FROM orders WHERE status = 'completed' GROUP BY merchant_id) s WHERE s.merchant_id = m.id`,
		`UPDATE merchants m SET rating_sum = s.total, rating_count = s.n
		   FROM (SELECT merchant_id, sum(rating) AS total, count(*) AS n FROM reviews GROUP BY merchant_id) s WHERE s.merchant_id = m.id`,
	}
	for _, s := range stmts {
		if _, err := tx.Exec(ctx, s); err != nil {
			return err
		}
	}
	return nil
}
