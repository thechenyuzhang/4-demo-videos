package httpapi

import (
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/http"
	"runtime/debug"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"

	"campusbite/api/internal/auth"
	"campusbite/api/internal/service"
	"campusbite/api/internal/store"
)

// observe records Prometheus metrics and a structured access log per request.
func (s *Server) observe(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		ww := middleware.NewWrapResponseWriter(w, r.ProtoMajor)
		s.Metrics.HTTPInFlight.Inc()
		defer s.Metrics.HTTPInFlight.Dec()
		next.ServeHTTP(ww, r)

		route := chi.RouteContext(r.Context()).RoutePattern()
		if route == "" {
			route = "unmatched"
		}
		status := ww.Status()
		if status == 0 {
			status = http.StatusOK
		}
		dur := time.Since(start)
		if route != "/api/v1/ws" {
			s.Metrics.HTTPRequests.WithLabelValues(r.Method, route, strconv.Itoa(status)).Inc()
			// Long-lived streams would distort the latency percentiles.
			if route != "/api/v1/ai/chat" {
				s.Metrics.HTTPDuration.WithLabelValues(r.Method, route).Observe(dur.Seconds())
			}
		}
		if route == "/metrics" || route == "/healthz" || route == "/readyz" || strings.HasPrefix(route, "/assets") {
			return
		}
		lvl := s.Log.Info
		if status >= 500 {
			lvl = s.Log.Error
		}
		lvl("http", "method", r.Method, "route", route, "path", r.URL.Path, "status", status,
			"duration_ms", float64(dur.Microseconds())/1000, "bytes", ww.BytesWritten(), "request_id", middleware.GetReqID(r.Context()))
	})
}

func (s *Server) recoverer(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if rec := recover(); rec != nil {
				if rec == http.ErrAbortHandler {
					panic(rec)
				}
				s.Log.Error("panic", "err", fmt.Sprint(rec), "stack", string(debug.Stack()))
				writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "服务器开小差了"})
			}
		}()
		next.ServeHTTP(w, r)
	})
}

// authenticate parses an optional bearer token into the request context.
func (s *Server) authenticate(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if tok := auth.TokenFromRequest(r); tok != "" {
			if c, err := s.Auth.Parse(tok); err == nil {
				r = r.WithContext(auth.WithClaims(r.Context(), c))
			}
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) requireAuth(h http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if auth.FromContext(r.Context()) == nil {
			writeError(w, &service.Error{Status: http.StatusUnauthorized, Msg: "请先登录"})
			return
		}
		h(w, r)
	}
}

func (s *Server) requireRole(role string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			c := auth.FromContext(r.Context())
			if c == nil {
				writeError(w, &service.Error{Status: http.StatusUnauthorized, Msg: "请先登录"})
				return
			}
			if c.Role != role || (role == auth.RoleMerchant && c.MerchantID == 0) {
				writeError(w, &service.Error{Status: http.StatusForbidden, Msg: "无权访问"})
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

type keyFunc func(*http.Request) string

func byIP(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		host = r.RemoteAddr
	}
	return "ip:" + host
}

func byUser(r *http.Request) string {
	if c := auth.FromContext(r.Context()); c != nil {
		return "u:" + strconv.FormatInt(c.UserID, 10)
	}
	return byIP(r)
}

// rateLimit applies a Redis fixed-window limit shared by all replicas.
func (s *Server) rateLimit(scope string, limit int, window time.Duration, key keyFunc) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			res, err := s.Limiter.Allow(r.Context(), scope+":"+key(r), limit, window)
			if err != nil {
				s.Log.Warn("rate limiter unavailable (fail-open)", "err", err)
			}
			w.Header().Set("X-RateLimit-Remaining", strconv.Itoa(res.Remaining))
			if !res.Allowed {
				s.Metrics.RateLimited.WithLabelValues(scope).Inc()
				w.Header().Set("Retry-After", strconv.Itoa(int(res.RetryAfter.Seconds())+1))
				writeError(w, &service.Error{Status: http.StatusTooManyRequests, Msg: "操作太频繁，请稍后再试"})
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, err error) {
	if se, ok := service.AsError(err); ok {
		writeJSON(w, se.Status, map[string]string{"error": se.Msg})
		return
	}
	if errors.Is(err, store.ErrNotFound) {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "资源不存在"})
		return
	}
	writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "服务器开小差了，请稍后再试"})
}

// fail logs unexpected errors and writes the response.
func (s *Server) fail(w http.ResponseWriter, r *http.Request, err error) {
	if _, ok := service.AsError(err); !ok && !errors.Is(err, store.ErrNotFound) {
		s.Log.Error("request failed", "err", err, "path", r.URL.Path, "request_id", middleware.GetReqID(r.Context()))
	}
	writeError(w, err)
}

func decode(r *http.Request, v any) error {
	r.Body = http.MaxBytesReader(nil, r.Body, 1<<20)
	dec := json.NewDecoder(r.Body)
	if err := dec.Decode(v); err != nil {
		return &service.Error{Status: http.StatusBadRequest, Msg: "请求格式错误"}
	}
	return nil
}

func pathID(r *http.Request, name string) (int64, error) {
	id, err := strconv.ParseInt(chi.URLParam(r, name), 10, 64)
	if err != nil || id <= 0 {
		return 0, &service.Error{Status: http.StatusBadRequest, Msg: "无效的编号"}
	}
	return id, nil
}

func claims(r *http.Request) *auth.Claims { return auth.FromContext(r.Context()) }
