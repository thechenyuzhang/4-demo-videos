// Package metrics defines the Prometheus collectors exported on /metrics.
package metrics

import (
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/collectors"
)

// Metrics groups every collector of the API.
type Metrics struct {
	Registry         *prometheus.Registry
	HTTPRequests     *prometheus.CounterVec
	HTTPDuration     *prometheus.HistogramVec
	HTTPInFlight     prometheus.Gauge
	WSConnections    prometheus.Gauge
	EventsPublished  *prometheus.CounterVec
	OrdersCreated    *prometheus.CounterVec
	OrderTransitions *prometheus.CounterVec
	AIRequests       *prometheus.CounterVec
	AIToolCalls      *prometheus.CounterVec
	AIDuration       prometheus.Histogram
	CacheRequests    *prometheus.CounterVec
	RateLimited      *prometheus.CounterVec
	BuildInfo        *prometheus.GaugeVec
}

// New registers all collectors on a fresh registry.
func New() *Metrics {
	reg := prometheus.NewRegistry()
	m := &Metrics{
		Registry: reg,
		HTTPRequests: prometheus.NewCounterVec(prometheus.CounterOpts{
			Name: "campusbite_http_requests_total", Help: "HTTP requests by route, method and status code.",
		}, []string{"method", "route", "status"}),
		HTTPDuration: prometheus.NewHistogramVec(prometheus.HistogramOpts{
			Name: "campusbite_http_request_duration_seconds", Help: "HTTP request latency.",
			Buckets: []float64{.002, .005, .01, .025, .05, .1, .25, .5, 1, 2.5, 5, 10},
		}, []string{"method", "route"}),
		HTTPInFlight: prometheus.NewGauge(prometheus.GaugeOpts{
			Name: "campusbite_http_in_flight_requests", Help: "Requests currently being served.",
		}),
		WSConnections: prometheus.NewGauge(prometheus.GaugeOpts{
			Name: "campusbite_ws_connections", Help: "Open realtime WebSocket connections on this instance.",
		}),
		EventsPublished: prometheus.NewCounterVec(prometheus.CounterOpts{
			Name: "campusbite_events_published_total", Help: "Realtime events published to Redis pub/sub.",
		}, []string{"type"}),
		OrdersCreated: prometheus.NewCounterVec(prometheus.CounterOpts{
			Name: "campusbite_orders_created_total", Help: "Orders placed, by payment method.",
		}, []string{"payment_method"}),
		OrderTransitions: prometheus.NewCounterVec(prometheus.CounterOpts{
			Name: "campusbite_order_transitions_total", Help: "Order status transitions, by target status.",
		}, []string{"to"}),
		AIRequests: prometheus.NewCounterVec(prometheus.CounterOpts{
			Name: "campusbite_ai_requests_total", Help: "AI ordering assistant conversations, by outcome.",
		}, []string{"outcome"}),
		AIToolCalls: prometheus.NewCounterVec(prometheus.CounterOpts{
			Name: "campusbite_ai_tool_calls_total", Help: "Tool calls made by the AI assistant.",
		}, []string{"tool"}),
		AIDuration: prometheus.NewHistogram(prometheus.HistogramOpts{
			Name: "campusbite_ai_turn_duration_seconds", Help: "Latency of a full AI assistant turn.",
			Buckets: []float64{.5, 1, 2, 4, 8, 15, 30, 60},
		}),
		CacheRequests: prometheus.NewCounterVec(prometheus.CounterOpts{
			Name: "campusbite_cache_requests_total", Help: "Redis cache lookups by cache and result.",
		}, []string{"cache", "result"}),
		RateLimited: prometheus.NewCounterVec(prometheus.CounterOpts{
			Name: "campusbite_rate_limited_total", Help: "Requests rejected by the Redis rate limiter.",
		}, []string{"scope"}),
		BuildInfo: prometheus.NewGaugeVec(prometheus.GaugeOpts{
			Name: "campusbite_build_info", Help: "Build information.",
		}, []string{"version", "commit", "goversion"}),
	}
	reg.MustRegister(
		collectors.NewGoCollector(),
		collectors.NewProcessCollector(collectors.ProcessCollectorOpts{}),
		m.HTTPRequests, m.HTTPDuration, m.HTTPInFlight, m.WSConnections, m.EventsPublished,
		m.OrdersCreated, m.OrderTransitions, m.AIRequests, m.AIToolCalls, m.AIDuration,
		m.CacheRequests, m.RateLimited, m.BuildInfo,
	)
	return m
}
