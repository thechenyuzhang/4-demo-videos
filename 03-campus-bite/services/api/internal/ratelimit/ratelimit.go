// Package ratelimit implements a Redis fixed-window rate limiter shared by all
// API replicas.
package ratelimit

import (
	"context"
	"time"

	"github.com/redis/go-redis/v9"
)

// Limiter counts requests per key per window in Redis.
type Limiter struct {
	rdb *redis.Client
}

// New returns a Limiter.
func New(rdb *redis.Client) *Limiter { return &Limiter{rdb: rdb} }

// Result is the outcome of a check.
type Result struct {
	Allowed    bool
	Remaining  int
	RetryAfter time.Duration
}

// Allow increments the counter for key and reports whether it is within limit.
// If Redis is unavailable the request is allowed (fail-open) and err is returned.
func (l *Limiter) Allow(ctx context.Context, key string, limit int, window time.Duration) (Result, error) {
	now := time.Now()
	bucket := now.Truncate(window)
	full := "cb:rl:" + key + ":" + bucket.Format("150405")
	pipe := l.rdb.TxPipeline()
	incr := pipe.Incr(ctx, full)
	pipe.ExpireNX(ctx, full, window+time.Second)
	if _, err := pipe.Exec(ctx); err != nil {
		return Result{Allowed: true, Remaining: limit}, err
	}
	n := int(incr.Val())
	if n > limit {
		return Result{Allowed: false, Remaining: 0, RetryAfter: bucket.Add(window).Sub(now)}, nil
	}
	return Result{Allowed: true, Remaining: limit - n}, nil
}
