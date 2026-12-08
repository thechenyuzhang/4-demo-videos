// Package cache is a small JSON read-through cache on Redis.
package cache

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/redis/go-redis/v9"

	"campusbite/api/internal/metrics"
)

// Cache stores JSON values under a "cb:cache:" prefix.
type Cache struct {
	rdb     *redis.Client
	metrics *metrics.Metrics
}

// New returns a Cache.
func New(rdb *redis.Client, m *metrics.Metrics) *Cache { return &Cache{rdb: rdb, metrics: m} }

func key(k string) string { return "cb:cache:" + k }

// Remember returns the cached value for k, or calls load, stores and returns it.
// Redis errors degrade gracefully to calling load directly.
func Remember[T any](ctx context.Context, c *Cache, name, k string, ttl time.Duration, load func(context.Context) (T, error)) (T, error) {
	var v T
	raw, err := c.rdb.Get(ctx, key(k)).Bytes()
	if err == nil && json.Unmarshal(raw, &v) == nil {
		c.metrics.CacheRequests.WithLabelValues(name, "hit").Inc()
		return v, nil
	}
	if err != nil && !errors.Is(err, redis.Nil) {
		c.metrics.CacheRequests.WithLabelValues(name, "error").Inc()
	} else {
		c.metrics.CacheRequests.WithLabelValues(name, "miss").Inc()
	}
	v, err = load(ctx)
	if err != nil {
		return v, err
	}
	if b, err := json.Marshal(v); err == nil {
		_ = c.rdb.Set(ctx, key(k), b, ttl).Err()
	}
	return v, nil
}

// Invalidate deletes cache keys.
func (c *Cache) Invalidate(ctx context.Context, keys ...string) {
	full := make([]string, len(keys))
	for i, k := range keys {
		full[i] = key(k)
	}
	_ = c.rdb.Del(ctx, full...).Err()
}
