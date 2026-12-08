package ai

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/cloudwego/eino/components/tool"
	"github.com/cloudwego/eino/components/tool/utils"

	"campusbite/api/internal/metrics"
	"campusbite/api/internal/service"
	"campusbite/api/internal/store"
)

var httpClient = &http.Client{Timeout: 60 * time.Second}

func newRequest(ctx context.Context, url string) (*http.Request, error) {
	return http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
}

// WarmUp asks Ollama to load the model into memory without generating text.
func (a *Assistant) WarmUp(ctx context.Context) error {
	body, _ := json.Marshal(map[string]any{"model": a.cfg.Model, "keep_alive": "30m", "options": map[string]any{"num_ctx": NumCtx}})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, strings.TrimRight(a.cfg.BaseURL, "/")+"/api/generate", bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := httpClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("ollama warm-up: status %d", resp.StatusCode)
	}
	return nil
}

// toolkit holds per-request state for the tools (the caller and the stream).
type toolkit struct {
	app     *service.App
	user    store.User
	emit    Emitter
	metrics *metrics.Metrics
}

// DishCard is the dish payload rendered as a card in the chat.
type DishCard struct {
	ID           int64    `json:"id"`
	MerchantID   int64    `json:"merchant_id"`
	MerchantName string   `json:"merchant_name"`
	Name         string   `json:"name"`
	Description  string   `json:"description"`
	PriceCents   int      `json:"price_cents"`
	Image        string   `json:"image"`
	Tags         []string `json:"tags"`
	Spicy        int      `json:"spicy"`
	SoldOut      bool     `json:"sold_out"`
	WaitMinutes  int      `json:"wait_minutes"`
	Reason       string   `json:"reason,omitempty"`
	HasOptions   bool     `json:"has_options"`
}

func card(d store.Dish, wait int, reason string) DishCard {
	return DishCard{ID: d.ID, MerchantID: d.MerchantID, MerchantName: d.MerchantName, Name: d.Name, Description: d.Description,
		PriceCents: d.PriceCents, Image: d.Image, Tags: d.Tags, Spicy: d.Spicy, SoldOut: d.IsSoldOut, WaitMinutes: wait,
		Reason: reason, HasOptions: len(d.Options) > 0}
}

// compact is the short form sent back to the model (keeps the context small).
func compact(d store.Dish, wait int) map[string]any {
	return map[string]any{"dish_id": d.ID, "name": d.Name, "shop": d.MerchantName, "price_yuan": float64(d.PriceCents) / 100,
		"spicy": service.SpicyLabel(d.Spicy), "tags": d.Tags, "wait_minutes": wait, "sold_out": d.IsSoldOut}
}

type searchArgs struct {
	Keyword  string  `json:"keyword" jsonschema_description:"菜名、食材或店铺关键词，例如 牛肉面、奶茶、清真"`
	MaxPrice float64 `json:"max_price,omitempty" jsonschema_description:"最高单价（元），不限制则不填"`
}

type recommendArgs struct {
	Budget  float64 `json:"budget,omitempty" jsonschema_description:"预算上限（元）。用户说“20块以内”就填 20；没提预算不填"`
	Spicy   string  `json:"spicy,omitempty" jsonschema:"enum=不限,enum=不辣,enum=微辣,enum=中辣,enum=特辣" jsonschema_description:"辣度偏好。想吃辣填 中辣 或 特辣，不吃辣填 不辣"`
	MaxWait int     `json:"max_wait,omitempty" jsonschema_description:"最多愿意等待的分钟数。用户说赶时间、别等太久填 10"`
	Dietary string  `json:"dietary,omitempty" jsonschema_description:"饮食限制，只能从 清真、素食、低脂、高蛋白、饮品 中选，多个用逗号分隔；没有就不填"`
	Craving string  `json:"craving,omitempty" jsonschema_description:"想吃的品类关键词，多个用逗号分隔，例如 面、米饭、汤、烧烤、奶茶、咖啡"`
	Count   int     `json:"count,omitempty" jsonschema_description:"推荐数量，默认 3"`
}

type addArgs struct {
	DishID      int64  `json:"dish_id" jsonschema_description:"菜品编号 dish_id（来自工具结果）"`
	Quantity    int    `json:"quantity,omitempty" jsonschema_description:"份数，默认 1"`
	Preferences string `json:"preferences,omitempty" jsonschema_description:"规格偏好原话，例如 微辣 加蛋 大份 / 少冰 五分糖"`
}

type waitArgs struct {
	Shop string `json:"shop,omitempty" jsonschema_description:"店铺名关键词；不填则返回所有店铺"`
}

func (tk *toolkit) tools() ([]tool.InvokableTool, error) {
	search, err := utils.InferTool("search_menu", "按关键词搜索全校食堂和店铺的菜单，返回菜品编号、价格、辣度和等待时间", tk.search)
	if err != nil {
		return nil, err
	}
	rec, err := utils.InferTool("recommend", "根据预算、辣度、等待时间、饮食要求和想吃的东西推荐菜品", tk.recommend)
	if err != nil {
		return nil, err
	}
	add, err := utils.InferTool("add_to_cart", "把指定菜品加入用户的购物车", tk.addToCart)
	if err != nil {
		return nil, err
	}
	wait, err := utils.InferTool("estimate_wait", "查询店铺当前排队单数和预计等待时间", tk.estimateWait)
	if err != nil {
		return nil, err
	}
	return []tool.InvokableTool{search, rec, add, wait}, nil
}

func (tk *toolkit) waits(ctx context.Context) (map[int64]store.Merchant, error) {
	shops, err := tk.app.Shops(ctx)
	if err != nil {
		return nil, err
	}
	out := make(map[int64]store.Merchant, len(shops))
	for _, s := range shops {
		out[s.ID] = s
	}
	return out, nil
}

func (tk *toolkit) search(ctx context.Context, in *searchArgs) (string, error) {
	res, err := tk.app.Search(ctx, in.Keyword, 12)
	if err != nil {
		return "", err
	}
	shops, err := tk.waits(ctx)
	if err != nil {
		return "", err
	}
	var cards []DishCard
	var out []map[string]any
	// a shop-name hit without dish hits: list that shop's popular dishes
	dishes := res.Dishes
	if len(dishes) == 0 && len(res.Shops) > 0 {
		menu, err := tk.app.Menu(ctx, res.Shops[0].ID)
		if err == nil {
			for _, c := range menu {
				dishes = append(dishes, c.Dishes...)
			}
		}
	}
	for _, d := range dishes {
		if in.MaxPrice > 0 && float64(d.PriceCents) > in.MaxPrice*100 {
			continue
		}
		s := shops[d.MerchantID]
		if !s.IsOpen {
			continue
		}
		if d.MerchantName == "" {
			d.MerchantName = s.Name
		}
		cards = append(cards, card(d, s.WaitMinutes, ""))
		out = append(out, compact(d, s.WaitMinutes))
		if len(cards) == 4 {
			break
		}
	}
	if len(cards) == 0 {
		return `{"results":[],"hint":"没有找到，换个关键词或调用 recommend"}`, nil
	}
	_ = tk.emit(Event{"type": "dishes", "title": "找到这些「" + in.Keyword + "」", "dishes": cards})
	b, _ := json.Marshal(map[string]any{"results": out})
	return string(b), nil
}

func splitList(s string) []string {
	f := func(r rune) bool { return r == ',' || r == '，' || r == '、' || r == ' ' || r == '/' }
	var out []string
	for _, p := range strings.FieldsFunc(s, f) {
		if p = strings.TrimSpace(p); p != "" && p != "不限" && p != "无" {
			out = append(out, p)
		}
	}
	return out
}

func (tk *toolkit) recommend(ctx context.Context, in *recommendArgs) (string, error) {
	q := service.RecommendQuery{
		BudgetCents: int(in.Budget * 100), Spicy: in.Spicy, MaxWait: in.MaxWait,
		Craving: splitList(in.Craving), Count: in.Count,
	}
	// Small models sometimes put spice levels or cravings into "dietary":
	// keep only real dietary restrictions and route the rest where it belongs.
	for _, d := range splitList(in.Dietary) {
		switch d {
		case "清真", "素食", "低脂", "高蛋白", "饮品":
			q.Dietary = append(q.Dietary, d)
		case "减脂", "轻食", "健身":
			q.Dietary = append(q.Dietary, "低脂")
		case "不辣", "清淡", "微辣", "中辣", "特辣":
			if q.Spicy == "" || q.Spicy == "不限" {
				q.Spicy = d
			}
		default:
			q.Craving = append(q.Craving, d)
		}
	}
	res, err := tk.app.RecommendFor(ctx, q)
	if err != nil {
		return "", err
	}
	if len(res.Items) == 0 {
		return `{"results":[],"hint":"没有符合条件的菜品"}`, nil
	}
	var cards []DishCard
	var out []map[string]any
	for _, it := range res.Items {
		cards = append(cards, card(it.Dish, it.WaitMinutes, strings.Join(it.Reasons, " · ")))
		c := compact(it.Dish, it.WaitMinutes)
		c["why"] = strings.Join(it.Reasons, "，")
		out = append(out, c)
	}
	title := "小刻为你挑了这些"
	if len(res.Relaxed) > 0 {
		title = "放宽了「" + strings.Join(res.Relaxed, "、") + "」后找到"
	}
	_ = tk.emit(Event{"type": "dishes", "title": title, "dishes": cards})
	b, _ := json.Marshal(map[string]any{"results": out, "relaxed_constraints": res.Relaxed})
	return string(b), nil
}

func (tk *toolkit) addToCart(ctx context.Context, in *addArgs) (string, error) {
	if in.DishID == 0 {
		return `{"ok":false,"error":"缺少 dish_id，请先搜索或推荐菜品"}`, nil
	}
	dish, err := tk.app.Store.GetDish(ctx, in.DishID)
	if err != nil {
		return `{"ok":false,"error":"菜品不存在"}`, nil
	}
	qty := in.Quantity
	if qty <= 0 {
		qty = 1
	}
	sel := service.MatchPreferences(dish.Options, in.Preferences)
	cart, line, err := tk.app.AddToCart(ctx, tk.user.ID, service.AddToCartInput{DishID: dish.ID, Qty: qty, Options: sel})
	if err != nil {
		if se, ok := service.AsError(err); ok {
			return fmt.Sprintf(`{"ok":false,"error":%q}`, se.Msg), nil
		}
		return "", err
	}
	groupTotal := 0
	for _, g := range cart.Groups {
		if g.MerchantID == dish.MerchantID {
			groupTotal = g.SubtotalCents
		}
	}
	wait := 0
	if shop, err := tk.app.Shop(ctx, dish.MerchantID); err == nil {
		wait = shop.WaitMinutes
	}
	_ = tk.emit(Event{"type": "cart", "dish": card(dish, wait, ""), "qty": qty, "options_text": line.OptionsText,
		"merchant_id": dish.MerchantID, "cart_count": cart.Count, "cart_total_cents": cart.TotalCents, "shop_subtotal_cents": groupTotal})
	b, _ := json.Marshal(map[string]any{"ok": true, "added": dish.Name, "shop": dish.MerchantName, "qty": qty, "options": line.OptionsText,
		"shop_subtotal_yuan": float64(groupTotal) / 100, "wait_minutes": wait, "cart_items": cart.Count, "cart_total_yuan": float64(cart.TotalCents) / 100})
	return string(b), nil
}

func (tk *toolkit) estimateWait(ctx context.Context, in *waitArgs) (string, error) {
	shops, err := tk.app.Shops(ctx)
	if err != nil {
		return "", err
	}
	var out []map[string]any
	var cards []store.Merchant
	for _, s := range shops {
		if in.Shop != "" && !strings.Contains(s.Name+s.Description+s.Location, in.Shop) {
			continue
		}
		cards = append(cards, s)
		out = append(out, map[string]any{"shop": s.Name, "open": s.IsOpen, "queue_orders": s.QueueLength, "wait_minutes": s.WaitMinutes, "location": s.Location})
	}
	if len(out) == 0 {
		return `{"results":[],"hint":"没有这家店"}`, nil
	}
	_ = tk.emit(Event{"type": "shops", "shops": cards})
	b, _ := json.Marshal(map[string]any{"results": out})
	return string(b), nil
}
