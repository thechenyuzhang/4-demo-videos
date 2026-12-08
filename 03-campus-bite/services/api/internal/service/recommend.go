package service

import (
	"cmp"
	"context"
	"math"
	"slices"
	"strconv"
	"strings"

	"campusbite/api/internal/domain"
	"campusbite/api/internal/store"
)

// RecommendQuery are the constraints extracted by the AI assistant.
type RecommendQuery struct {
	BudgetCents int      // 0 = no limit
	Spicy       string   // 不限 | 不辣 | 微辣 | 中辣 | 特辣
	MaxWait     int      // minutes, 0 = no limit
	Dietary     []string // 素食 | 清真 | 低脂 | 高蛋白 | 饮品 | 主食
	Craving     []string // free keywords: 面, 米饭, 汤, 甜 …
	Count       int
}

// Recommendation is a scored dish with a human-readable reason.
type Recommendation struct {
	Dish        store.Dish `json:"dish"`
	WaitMinutes int        `json:"wait_minutes"`
	Score       float64    `json:"score"`
	Reasons     []string   `json:"reasons"`
}

// RecommendResult wraps recommendations and whether constraints were relaxed.
type RecommendResult struct {
	Items   []Recommendation `json:"items"`
	Relaxed []string         `json:"relaxed"`
}

var spicyLabels = []string{"不辣", "微辣", "中辣", "特辣"}

// SpicyLabel returns the Chinese spice label for a level 0–3.
func SpicyLabel(level int) string {
	if level < 0 || level >= len(spicyLabels) {
		return "不辣"
	}
	return spicyLabels[level]
}

func spicyRange(pref string) (lo, hi int, ok bool) {
	switch strings.TrimSpace(pref) {
	case "不辣", "清淡":
		return 0, 0, true
	case "微辣":
		return 0, 1, true
	case "中辣":
		return 1, 2, true
	case "特辣", "重辣", "很辣":
		return 2, 3, true
	}
	return 0, 3, false
}

func hasDiet(d store.Dish, shop store.Merchant, diet string) bool {
	switch diet {
	case "清真":
		return shop.Category == "halal" || slices.Contains(d.Tags, "清真")
	case "低脂", "减脂", "轻食":
		return slices.Contains(d.Tags, "低脂") || (d.Calories > 0 && d.Calories <= 550 && shop.Category == "light")
	case "饮品":
		return shop.Category == "drinks"
	case "主食":
		return shop.Category != "drinks"
	default:
		return slices.Contains(d.Tags, diet)
	}
}

// Recommend ranks dishes against the query. Constraints are relaxed step by
// step (wait time, then cravings, then budget) when nothing matches, and the
// relaxed constraints are reported so the assistant can say so.
func Recommend(dishes []store.Dish, shops map[int64]store.Merchant, q RecommendQuery) RecommendResult {
	if q.Count <= 0 || q.Count > 5 {
		q.Count = 3
	}
	res := RecommendResult{Relaxed: []string{}}
	steps := []string{"", "等待时间", "辣度", "口味关键词", "预算"}
	for _, relax := range steps {
		switch relax {
		case "等待时间":
			if q.MaxWait == 0 {
				continue
			}
			q.MaxWait = 0
		case "辣度":
			if _, _, set := spicyRange(q.Spicy); !set {
				continue
			}
			q.Spicy = ""
		case "口味关键词":
			if len(q.Craving) == 0 {
				continue
			}
			q.Craving = nil
		case "预算":
			if q.BudgetCents == 0 {
				continue
			}
			q.BudgetCents = 0
		}
		if relax != "" {
			res.Relaxed = append(res.Relaxed, relax)
		}
		res.Items = rank(dishes, shops, q)
		if len(res.Items) > 0 {
			return res
		}
	}
	return res
}

func rank(dishes []store.Dish, shops map[int64]store.Merchant, q RecommendQuery) []Recommendation {
	lo, hi, spicySet := spicyRange(q.Spicy)
	var cands []Recommendation
	for _, d := range dishes {
		shop, ok := shops[d.MerchantID]
		if !ok || !shop.IsOpen || d.IsSoldOut {
			continue
		}
		if q.BudgetCents > 0 && d.PriceCents > q.BudgetCents {
			continue
		}
		if spicySet && (d.Spicy < lo || d.Spicy > hi) {
			continue
		}
		if q.MaxWait > 0 && shop.WaitMinutes > q.MaxWait {
			continue
		}
		diet := true
		for _, t := range q.Dietary {
			if t = strings.TrimSpace(t); t != "" && !hasDiet(d, shop, t) {
				diet = false
				break
			}
		}
		if !diet {
			continue
		}
		hay := strings.ToLower(d.Name + " " + d.Description + " " + d.CategoryName + " " + strings.Join(d.Tags, " ") + " " + shop.Name)
		matched := 0
		for _, c := range q.Craving {
			if c = strings.ToLower(strings.TrimSpace(c)); c != "" && strings.Contains(hay, c) {
				matched++
			}
		}
		if len(q.Craving) > 0 && matched == 0 {
			continue
		}
		r := Recommendation{Dish: d, WaitMinutes: shop.WaitMinutes}
		r.Score = float64(matched)*3 + math.Log1p(float64(d.MonthlySales))*0.6 + shop.Rating - float64(shop.WaitMinutes)/10
		if slices.Contains(d.Tags, "招牌") {
			r.Score += 0.8
		}
		if spicySet && hi >= 2 && d.Spicy == hi {
			r.Score += 1
		}
		if q.BudgetCents > 0 {
			r.Reasons = append(r.Reasons, "在预算内")
		}
		if matched > 0 {
			r.Reasons = append(r.Reasons, "符合口味")
		}
		if spicySet {
			r.Reasons = append(r.Reasons, SpicyLabel(d.Spicy))
		}
		r.Reasons = append(r.Reasons, "约 "+strconv.Itoa(shop.WaitMinutes)+" 分钟可取")
		if slices.Contains(d.Tags, "招牌") {
			r.Reasons = append(r.Reasons, "招牌")
		}
		cands = append(cands, r)
	}
	slices.SortStableFunc(cands, func(a, b Recommendation) int {
		if c := cmp.Compare(b.Score, a.Score); c != 0 {
			return c
		}
		return cmp.Compare(a.Dish.ID, b.Dish.ID)
	})
	// Diversity: at most two dishes per shop.
	perShop := map[int64]int{}
	var out []Recommendation
	for _, c := range cands {
		if perShop[c.Dish.MerchantID] >= 2 {
			continue
		}
		perShop[c.Dish.MerchantID]++
		out = append(out, c)
		if len(out) == q.Count {
			break
		}
	}
	return out
}

// RecommendFor runs Recommend on live data.
func (a *App) RecommendFor(ctx context.Context, q RecommendQuery) (RecommendResult, error) {
	dishes, err := a.AllDishes(ctx)
	if err != nil {
		return RecommendResult{}, err
	}
	shops, err := a.Shops(ctx)
	if err != nil {
		return RecommendResult{}, err
	}
	byID := make(map[int64]store.Merchant, len(shops))
	for _, s := range shops {
		byID[s.ID] = s
	}
	return Recommend(dishes, byID, q), nil
}

// MatchPreferences maps free text such as "微辣 加蛋 大份" onto a dish's option
// groups, choosing every mentioned choice (single groups keep the first).
func MatchPreferences(groups []domain.OptionGroup, text string) domain.Selection {
	sel := domain.Selection{}
	if strings.TrimSpace(text) == "" {
		return sel
	}
	text = expandPreferences(text)
	for _, g := range groups {
		for _, c := range g.Choices {
			if !strings.Contains(text, c.Name) {
				continue
			}
			if g.Type == "single" {
				if len(sel[g.Name]) == 0 {
					sel[g.Name] = []string{c.Name}
				}
				continue
			}
			if g.Max == 0 || len(sel[g.Name]) < g.Max {
				sel[g.Name] = append(sel[g.Name], c.Name)
			}
		}
	}
	return sel
}

// preferenceSynonyms lets everyday wording match the option names shops use
// (e.g. a 微辣 request picks 少辣 on a noodle shop's 辣子 group).
var preferenceSynonyms = [][]string{
	{"不辣", "不加辣", "免辣", "不要辣"},
	{"微辣", "少辣", "小辣", "一点点辣"},
	{"中辣", "正常辣", "标准辣"},
	{"特辣", "多辣", "重辣", "爆辣"},
	{"加蛋", "加煎蛋", "加卤蛋", "加溏心蛋"},
	{"少糖", "三分糖"},
	{"半糖", "五分糖"},
	{"无糖", "不另外加糖"},
	{"热饮", "热的", "温热"},
}

func expandPreferences(text string) string {
	extra := []string{}
	for _, group := range preferenceSynonyms {
		for _, w := range group {
			if strings.Contains(text, w) {
				extra = append(extra, group...)
				break
			}
		}
	}
	if len(extra) == 0 {
		return text
	}
	return text + " " + strings.Join(extra, " ")
}
