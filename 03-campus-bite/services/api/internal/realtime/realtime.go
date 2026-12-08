// Package realtime fans order/menu events out to WebSocket clients. Events are
// published to Redis pub/sub so that every API replica receives them and
// forwards them to its locally connected clients (horizontal scale-out).
package realtime

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"strings"
	"sync"
	"time"

	"github.com/redis/go-redis/v9"

	"campusbite/api/internal/metrics"
)

const channelPrefix = "cb:events:"

// Event is the envelope sent to clients.
type Event struct {
	Type  string `json:"type"`
	Topic string `json:"topic"`
	Data  any    `json:"data"`
	TS    int64  `json:"ts"`
}

// Topic helpers.
func UserTopic(id int64) string     { return fmt.Sprintf("user:%d", id) }
func MerchantTopic(id int64) string { return fmt.Sprintf("merchant:%d", id) }

// BroadcastTopic reaches every connected client.
const BroadcastTopic = "broadcast"

// Bus publishes events to Redis.
type Bus struct {
	rdb     *redis.Client
	log     *slog.Logger
	metrics *metrics.Metrics
}

// NewBus returns a publisher.
func NewBus(rdb *redis.Client, log *slog.Logger, m *metrics.Metrics) *Bus {
	return &Bus{rdb: rdb, log: log, metrics: m}
}

// Publish sends an event to a topic. Failures are logged, never fatal: realtime
// is best-effort and clients re-sync over REST on reconnect.
func (b *Bus) Publish(ctx context.Context, topic, typ string, data any) {
	payload, err := json.Marshal(Event{Type: typ, Topic: topic, Data: data, TS: time.Now().UnixMilli()})
	if err != nil {
		b.log.Error("realtime: marshal", "err", err, "type", typ)
		return
	}
	if err := b.rdb.Publish(ctx, channelPrefix+topic, payload).Err(); err != nil {
		b.log.Warn("realtime: publish failed", "err", err, "topic", topic, "type", typ)
		return
	}
	b.metrics.EventsPublished.WithLabelValues(typ).Inc()
}

// Client is a connected subscriber.
type Client struct {
	Send   chan []byte
	topics []string
	once   sync.Once
	closed chan struct{}
}

// Closed is signalled when the hub drops the client (slow consumer or shutdown).
func (c *Client) Closed() <-chan struct{} { return c.closed }

func (c *Client) close() { c.once.Do(func() { close(c.closed) }) }

// Hub tracks local clients by topic.
type Hub struct {
	rdb     *redis.Client
	log     *slog.Logger
	metrics *metrics.Metrics
	mu      sync.RWMutex
	topics  map[string]map[*Client]struct{}
	count   int
}

// NewHub returns an empty hub.
func NewHub(rdb *redis.Client, log *slog.Logger, m *metrics.Metrics) *Hub {
	return &Hub{rdb: rdb, log: log, metrics: m, topics: map[string]map[*Client]struct{}{}}
}

// Register adds a client subscribed to topics.
func (h *Hub) Register(topics ...string) *Client {
	c := &Client{Send: make(chan []byte, 64), topics: topics, closed: make(chan struct{})}
	h.mu.Lock()
	for _, t := range topics {
		if h.topics[t] == nil {
			h.topics[t] = map[*Client]struct{}{}
		}
		h.topics[t][c] = struct{}{}
	}
	h.count++
	h.mu.Unlock()
	h.metrics.WSConnections.Inc()
	return c
}

// Unregister removes a client.
func (h *Hub) Unregister(c *Client) {
	h.mu.Lock()
	removed := false
	for _, t := range c.topics {
		if set, ok := h.topics[t]; ok {
			if _, ok := set[c]; ok {
				delete(set, c)
				removed = true
			}
			if len(set) == 0 {
				delete(h.topics, t)
			}
		}
	}
	if removed {
		h.count--
	}
	h.mu.Unlock()
	if removed {
		h.metrics.WSConnections.Dec()
	}
	c.close()
}

// Count returns the number of connected clients on this instance.
func (h *Hub) Count() int {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return h.count
}

func (h *Hub) dispatch(topic string, payload []byte) {
	h.mu.RLock()
	var slow []*Client
	for c := range h.topics[topic] {
		select {
		case c.Send <- payload:
		default:
			slow = append(slow, c)
		}
	}
	h.mu.RUnlock()
	for _, c := range slow {
		h.log.Warn("realtime: dropping slow client", "topic", topic)
		h.Unregister(c)
	}
}

// Run subscribes to every event channel and dispatches until ctx is done.
func (h *Hub) Run(ctx context.Context) {
	for ctx.Err() == nil {
		sub := h.rdb.PSubscribe(ctx, channelPrefix+"*")
		ch := sub.Channel(redis.WithChannelSize(256))
		h.log.Info("realtime: subscribed to redis pub/sub", "pattern", channelPrefix+"*")
	loop:
		for {
			select {
			case <-ctx.Done():
				break loop
			case msg, ok := <-ch:
				if !ok {
					break loop
				}
				h.dispatch(strings.TrimPrefix(msg.Channel, channelPrefix), []byte(msg.Payload))
			}
		}
		_ = sub.Close()
		if ctx.Err() == nil {
			h.log.Warn("realtime: subscription lost, retrying")
			time.Sleep(time.Second)
		}
	}
	h.mu.Lock()
	for _, set := range h.topics {
		for c := range set {
			c.close()
		}
	}
	h.mu.Unlock()
}
