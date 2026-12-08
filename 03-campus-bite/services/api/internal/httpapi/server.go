// Package httpapi exposes the REST + WebSocket API, health probes and metrics.
package httpapi

import (
	"context"
	"io/fs"
	"log/slog"
	"net/http"
	"sync/atomic"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/prometheus/client_golang/prometheus/promhttp"
	"github.com/redis/go-redis/v9"

	"campusbite/api/internal/ai"
	"campusbite/api/internal/auth"
	"campusbite/api/internal/config"
	"campusbite/api/internal/metrics"
	"campusbite/api/internal/ratelimit"
	"campusbite/api/internal/realtime"
	"campusbite/api/internal/service"
)

// Deps are the collaborators of the HTTP server.
type Deps struct {
	Config  config.Config
	App     *service.App
	AI      *ai.Assistant
	Auth    *auth.Issuer
	Hub     *realtime.Hub
	Limiter *ratelimit.Limiter
	Metrics *metrics.Metrics
	Log     *slog.Logger
	Pool    *pgxpool.Pool
	Redis   *redis.Client
	Assets  fs.FS
	OpenAPI []byte
	Reset   func(context.Context) error
}

// Server holds the router and readiness state.
type Server struct {
	Deps
	started  time.Time
	draining atomic.Bool
}

// New builds the server.
func New(d Deps) *Server {
	return &Server{Deps: d, started: time.Now()}
}

// Drain makes /readyz fail so load balancers stop routing new traffic.
func (s *Server) Drain() { s.draining.Store(true) }

// Router builds the chi router.
func (s *Server) Router() http.Handler {
	r := chi.NewRouter()
	r.Use(middleware.RequestID, middleware.RealIP, s.recoverer, s.observe)
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins: s.Config.CORSOrigins,
		AllowedMethods: []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowedHeaders: []string{"Authorization", "Content-Type", "X-Admin-Token", "X-Request-Id"},
		ExposedHeaders: []string{"X-Request-Id", "Retry-After", "X-RateLimit-Remaining"},
		MaxAge:         600,
	}))
	r.Use(s.authenticate)

	r.Get("/healthz", s.healthz)
	r.Get("/readyz", s.readyz)
	r.Method(http.MethodGet, "/metrics", promhttp.HandlerFor(s.Metrics.Registry, promhttp.HandlerOpts{Registry: s.Metrics.Registry}))
	r.Get("/openapi.yaml", s.openapi)
	r.Get("/docs", s.docs)
	r.Get("/", s.index)
	r.Handle("/assets/*", s.assets())

	r.Route("/api/v1", func(r chi.Router) {
		r.With(s.rateLimit("login", 20, time.Minute, byIP)).Post("/auth/login", s.login)
		r.Get("/auth/me", s.requireAuth(s.me))
		r.Get("/ws", s.websocket)

		r.Get("/home", s.home)
		r.Get("/shops", s.listShops)
		r.Get("/shops/{id}", s.getShop)
		r.Get("/shops/{id}/menu", s.getMenu)
		r.Get("/shops/{id}/reviews", s.shopReviews)
		r.Get("/dishes/{id}", s.getDish)
		r.Get("/search", s.search)
		r.With(s.requireRole(auth.RoleMerchant)).Get("/ops/status", s.opsStatus)

		r.Group(func(r chi.Router) {
			r.Use(s.requireRole(auth.RoleStudent))
			r.Get("/me", s.profile)
			r.Get("/me/coupons", s.myCoupons)
			r.Get("/me/favorites", s.myFavorites)
			r.Put("/me/favorites/{merchantID}", s.setFavorite(true))
			r.Delete("/me/favorites/{merchantID}", s.setFavorite(false))
			r.Get("/me/wallet", s.wallet)
			r.Post("/me/wallet/topup", s.topUp)

			r.Get("/cart", s.getCart)
			r.Post("/cart/items", s.addCartItem)
			r.Patch("/cart/items/{lineID}", s.updateCartItem)
			r.Delete("/cart/items/{lineID}", s.deleteCartItem)
			r.Delete("/cart", s.clearCart)
			r.Get("/checkout", s.checkout)

			r.With(s.rateLimit("orders", 30, time.Minute, byUser)).Post("/orders", s.placeOrder)
			r.Get("/orders", s.myOrders)
			r.Get("/orders/{id}", s.myOrder)
			r.Post("/orders/{id}/cancel", s.cancelOrder)
			r.Post("/orders/{id}/confirm", s.confirmPickup)
			r.Post("/orders/{id}/reorder", s.reorder)
			r.Post("/orders/{id}/review", s.reviewOrder)
			r.Get("/review-tags", s.reviewTags)

			r.With(s.rateLimit("ai", 20, time.Minute, byUser)).Post("/ai/chat", s.aiChat)
		})

		r.Route("/merchant", func(r chi.Router) {
			r.Use(s.requireRole(auth.RoleMerchant))
			r.Get("/store", s.merchantStore)
			r.Patch("/store", s.updateStore)
			r.Get("/orders", s.merchantOrders)
			r.Post("/orders/{id}/{action}", s.merchantTransition)
			r.Get("/menu", s.merchantMenu)
			r.Post("/dishes", s.createDish)
			r.Patch("/dishes/{id}", s.updateDish)
			r.Delete("/dishes/{id}", s.deleteDish)
			r.Post("/categories", s.createCategory)
			r.Patch("/categories/{id}", s.updateCategory)
			r.Delete("/categories/{id}", s.deleteCategory)
			r.Get("/images", s.imageLibrary)
			r.Get("/analytics", s.analytics)
			r.Get("/reviews", s.merchantReviews)
			r.Post("/reviews/{id}/reply", s.replyReview)
		})

		r.Post("/admin/reset", s.reset)
	})
	return r
}
