package ratelimit

import (
	"context"
	"testing"
	"time"

	"github.com/alicebob/miniredis/v2"
	"github.com/redis/go-redis/v9"
)

func TestAllow(t *testing.T) {
	mr := miniredis.RunT(t)
	l := New(redis.NewClient(&redis.Options{Addr: mr.Addr()}))
	ctx := context.Background()

	tests := []struct {
		name          string
		key           string
		limit         int
		calls         int
		wantAllowed   bool
		wantRemaining int
	}{
		{"first call", "a", 3, 1, true, 2},
		{"at limit", "b", 3, 3, true, 0},
		{"over limit", "c", 3, 4, false, 0},
		{"keys are isolated", "d", 1, 1, true, 0},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			var res Result
			var err error
			for i := 0; i < tt.calls; i++ {
				res, err = l.Allow(ctx, tt.key, tt.limit, time.Minute)
				if err != nil {
					t.Fatal(err)
				}
			}
			if res.Allowed != tt.wantAllowed || res.Remaining != tt.wantRemaining {
				t.Fatalf("got %+v, want allowed=%v remaining=%d", res, tt.wantAllowed, tt.wantRemaining)
			}
			if !res.Allowed && res.RetryAfter <= 0 {
				t.Fatalf("RetryAfter should be positive, got %v", res.RetryAfter)
			}
		})
	}
}

func TestAllowFailsOpen(t *testing.T) {
	l := New(redis.NewClient(&redis.Options{Addr: "127.0.0.1:1", DialTimeout: 50 * time.Millisecond, MaxRetries: -1}))
	res, err := l.Allow(context.Background(), "x", 1, time.Minute)
	if err == nil || !res.Allowed {
		t.Fatalf("expected fail-open with error, got %+v %v", res, err)
	}
}
