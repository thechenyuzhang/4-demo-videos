// Package service implements CampusBite's use cases on top of the store,
// Redis (cart, cache, pub/sub) and the pure domain rules.
package service

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"slices"
	"strings"
	"time"

	"github.com/redis/go-redis/v9"

	"campusbite/api/internal/cache"
	"campusbite/api/internal/metrics"
	"campusbite/api/internal/realtime"
	"campusbite/api/internal/store"
)

// App is the application service shared by HTTP handlers and the AI tools.
type App struct {
	Store   *store.Store
	Cache   *cache.Cache
	Bus     *realtime.Bus
	Redis   *redis.Client
	Metrics *metrics.Metrics
	Log     *slog.Logger
	Now     func() time.Time
}

// Error is a user-facing error with an HTTP status.
type Error struct {
	Status int
	Msg    string
}

func (e *Error) Error() string { return e.Msg }

func userErr(status int, format string, args ...any) error {
	return &Error{Status: status, Msg: fmt.Sprintf(format, args...)}
}

// AsError extracts a service error.
func AsError(err error) (*Error, bool) {
	var e *Error
	ok := errors.As(err, &e)
	return e, ok
}

// CategoryChip is a home-screen category shortcut.
type CategoryChip struct {
	Key   string `json:"key"`
	Name  string `json:"name"`
	Emoji string `json:"emoji"`
	Color string `json:"color"`
}

// Categories shown on the home screen (keys match merchants.category).
var Categories = []CategoryChip{
	{"canteen", "食堂快餐", "🍛", "#FFE3D6"},
	{"noodles", "面食粉面", "🍜", "#FFF1C9"},
	{"halal", "清真风味", "🥙", "#E3F4E1"},
	{"light", "轻食沙拉", "🥗", "#DDF3E4"},
	{"drinks", "奶茶咖啡", "🧋", "#F6E6D8"},
	{"bbq", "夜宵烧烤", "🍢", "#FFE0DA"},
}

const (
	cacheMerchants = "merchants"
	cacheDishes    = "dishes:all"
)

func menuKey(id int64) string { return fmt.Sprintf("menu:%d", id) }

// Shops returns all merchants with live queue/wait information.
func (a *App) Shops(ctx context.Context) ([]store.Merchant, error) {
	list, err := cache.Remember(ctx, a.Cache, "merchants", cacheMerchants, time.Minute, a.Store.ListMerchants)
	if err != nil {
		return nil, err
	}
	queues, err := a.Store.QueueLengths(ctx)
	if err != nil {
		return nil, err
	}
	for i := range list {
		list[i].ApplyQueue(queues[list[i].ID])
	}
	return list, nil
}

// Shop returns one merchant with live wait information.
func (a *App) Shop(ctx context.Context, id int64) (store.Merchant, error) {
	shops, err := a.Shops(ctx)
	if err != nil {
		return store.Merchant{}, err
	}
	for _, s := range shops {
		if s.ID == id {
			return s, nil
		}
	}
	return store.Merchant{}, userErr(404, "店铺不存在")
}

// Menu returns a merchant menu (Redis-cached, invalidated on every edit).
func (a *App) Menu(ctx context.Context, merchantID int64) ([]store.Category, error) {
	return cache.Remember(ctx, a.Cache, "menu", menuKey(merchantID), 10*time.Minute, func(ctx context.Context) ([]store.Category, error) {
		return a.Store.Menu(ctx, merchantID)
	})
}

// AllDishes returns every dish (cached) for search and AI recommendations.
func (a *App) AllDishes(ctx context.Context) ([]store.Dish, error) {
	return cache.Remember(ctx, a.Cache, "dishes", cacheDishes, 5*time.Minute, a.Store.AllDishes)
}

// SearchResult is the payload of the search endpoint.
type SearchResult struct {
	Shops  []store.Merchant `json:"shops"`
	Dishes []store.Dish     `json:"dishes"`
}

// Search finds shops and dishes whose text matches every token of q.
func (a *App) Search(ctx context.Context, q string, limit int) (SearchResult, error) {
	res := SearchResult{Shops: []store.Merchant{}, Dishes: []store.Dish{}}
	tokens := strings.Fields(strings.ToLower(q))
	if len(tokens) == 0 {
		return res, nil
	}
	shops, err := a.Shops(ctx)
	if err != nil {
		return res, err
	}
	for _, s := range shops {
		if matchAll(tokens, s.Name, s.Description, s.Location, strings.Join(s.Tags, " "), categoryName(s.Category)) {
			res.Shops = append(res.Shops, s)
		}
	}
	dishes, err := a.AllDishes(ctx)
	if err != nil {
		return res, err
	}
	type scored struct {
		d store.Dish
		s int
	}
	var hits []scored
	for _, d := range dishes {
		if !matchAll(tokens, d.Name, d.Description, d.MerchantName, d.CategoryName, strings.Join(d.Tags, " ")) {
			continue
		}
		score := d.MonthlySales
		if strings.Contains(strings.ToLower(d.Name), tokens[0]) {
			score += 100000
		}
		hits = append(hits, scored{d, score})
	}
	slices.SortStableFunc(hits, func(x, y scored) int { return y.s - x.s })
	for i, h := range hits {
		if i >= limit {
			break
		}
		res.Dishes = append(res.Dishes, h.d)
	}
	return res, nil
}

func categoryName(key string) string {
	for _, c := range Categories {
		if c.Key == key {
			return c.Name
		}
	}
	return ""
}

func matchAll(tokens []string, fields ...string) bool {
	hay := strings.ToLower(strings.Join(fields, " "))
	for _, t := range tokens {
		if !strings.Contains(hay, t) {
			return false
		}
	}
	return true
}

// InvalidateMenu drops cached menu data after a merchant edit.
func (a *App) InvalidateMenu(ctx context.Context, merchantID int64) {
	a.Cache.Invalidate(ctx, menuKey(merchantID), cacheDishes)
}

// InvalidateMerchants drops the cached merchant list after a settings change.
func (a *App) InvalidateMerchants(ctx context.Context) {
	a.Cache.Invalidate(ctx, cacheMerchants)
}

// PublishShop broadcasts the live state of a shop (open/closed, queue, wait).
func (a *App) PublishShop(ctx context.Context, merchantID int64) {
	shop, err := a.Shop(ctx, merchantID)
	if err != nil {
		a.Log.Warn("publish shop", "err", err)
		return
	}
	a.Bus.Publish(ctx, realtime.BroadcastTopic, "shop.updated", shop)
}
