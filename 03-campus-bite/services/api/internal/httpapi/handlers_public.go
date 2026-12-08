package httpapi

import (
	"context"
	"io/fs"
	"net/http"
	"os"
	"path"
	"runtime"
	"strconv"
	"strings"
	"time"

	"campusbite/api/internal/auth"
	"campusbite/api/internal/service"
	"campusbite/api/internal/store"
)

func (s *Server) healthz(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{"status": "ok", "uptime_seconds": int(time.Since(s.started).Seconds())})
}

func (s *Server) readyz(w http.ResponseWriter, r *http.Request) {
	if s.draining.Load() {
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"status": "draining"})
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
	defer cancel()
	checks := map[string]string{"postgres": "ok", "redis": "ok"}
	status := http.StatusOK
	if err := s.Pool.Ping(ctx); err != nil {
		checks["postgres"], status = err.Error(), http.StatusServiceUnavailable
	}
	if err := s.Redis.Ping(ctx).Err(); err != nil {
		checks["redis"], status = err.Error(), http.StatusServiceUnavailable
	}
	writeJSON(w, status, map[string]any{"status": map[bool]string{true: "ready", false: "not_ready"}[status == http.StatusOK], "checks": checks})
}

func (s *Server) index(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{
		"name": "CampusBite API", "version": s.Config.Version, "docs": "/docs", "openapi": "/openapi.yaml", "metrics": "/metrics",
	})
}

func (s *Server) openapi(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/yaml; charset=utf-8")
	_, _ = w.Write(s.OpenAPI)
}

const docsHTML = `<!doctype html><html><head><meta charset="utf-8"><title>CampusBite API</title>
<meta name="viewport" content="width=device-width, initial-scale=1"></head><body>
<script id="api-reference" data-url="/openapi.yaml"></script>
<script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference"></script></body></html>`

func (s *Server) docs(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_, _ = w.Write([]byte(docsHTML))
}

func (s *Server) assets() http.Handler {
	fsrv := http.StripPrefix("/assets/", http.FileServer(http.FS(s.Assets)))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "public, max-age=86400")
		w.Header().Set("Access-Control-Allow-Origin", "*")
		fsrv.ServeHTTP(w, r)
	})
}

type loginReq struct {
	Username string `json:"username"`
	Password string `json:"password"`
	Role     string `json:"role"`
}

func (s *Server) login(w http.ResponseWriter, r *http.Request) {
	var in loginReq
	if err := decode(r, &in); err != nil {
		s.fail(w, r, err)
		return
	}
	u, err := s.App.Store.UserByUsername(r.Context(), strings.TrimSpace(in.Username))
	if err != nil || !auth.CheckPassword(u.PasswordHash, in.Password) {
		writeError(w, &service.Error{Status: http.StatusUnauthorized, Msg: "账号或密码错误"})
		return
	}
	if in.Role != "" && in.Role != u.Role {
		msg := "请使用学生账号登录"
		if in.Role == auth.RoleMerchant {
			msg = "请使用商家账号登录"
		}
		writeError(w, &service.Error{Status: http.StatusForbidden, Msg: msg})
		return
	}
	var mid int64
	if u.MerchantID != nil {
		mid = *u.MerchantID
	}
	tok, err := s.Auth.Issue(u.ID, u.Role, mid, u.Name, time.Now())
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"token": tok, "user": u})
}

func (s *Server) me(w http.ResponseWriter, r *http.Request) {
	u, err := s.App.Store.UserByID(r.Context(), claims(r).UserID)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, u)
}

func (s *Server) home(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	banners, err := s.App.Store.ListBanners(ctx)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	shops, err := s.App.Shops(ctx)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"banners": banners, "categories": service.Categories, "shops": shops})
}

func (s *Server) listShops(w http.ResponseWriter, r *http.Request) {
	shops, err := s.App.Shops(r.Context())
	if err != nil {
		s.fail(w, r, err)
		return
	}
	if cat := r.URL.Query().Get("category"); cat != "" {
		var filtered []store.Merchant
		for _, sh := range shops {
			if sh.Category == cat {
				filtered = append(filtered, sh)
			}
		}
		shops = filtered
	}
	if shops == nil {
		shops = []store.Merchant{}
	}
	writeJSON(w, http.StatusOK, shops)
}

func (s *Server) getShop(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r, "id")
	if err != nil {
		s.fail(w, r, err)
		return
	}
	shop, err := s.App.Shop(r.Context(), id)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	resp := map[string]any{"shop": shop, "favorite": false}
	if c := claims(r); c != nil && c.Role == auth.RoleStudent {
		if favs, err := s.App.Store.Favorites(r.Context(), c.UserID); err == nil {
			for _, f := range favs {
				if f == id {
					resp["favorite"] = true
				}
			}
		}
	}
	writeJSON(w, http.StatusOK, resp)
}

func (s *Server) getMenu(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r, "id")
	if err != nil {
		s.fail(w, r, err)
		return
	}
	menu, err := s.App.Menu(r.Context(), id)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, menu)
}

func (s *Server) shopReviews(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r, "id")
	if err != nil {
		s.fail(w, r, err)
		return
	}
	reviews, err := s.App.Store.ListReviews(r.Context(), store.ReviewFilter{MerchantID: id, Limit: 20})
	if err != nil {
		s.fail(w, r, err)
		return
	}
	sum, err := s.App.Store.SummarizeReviews(r.Context(), id)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"summary": sum, "reviews": nonNil(reviews)})
}

func (s *Server) getDish(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r, "id")
	if err != nil {
		s.fail(w, r, err)
		return
	}
	d, err := s.App.Store.GetDish(r.Context(), id)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, d)
}

func (s *Server) search(w http.ResponseWriter, r *http.Request) {
	res, err := s.App.Search(r.Context(), r.URL.Query().Get("q"), 30)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, res)
}

func (s *Server) opsStatus(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
	defer cancel()
	host := os.Getenv("POD_NAME") // downward API in k8s; dev.sh sets a neutral name
	if host == "" {
		host, _ = os.Hostname()
	}
	var mem runtime.MemStats
	runtime.ReadMemStats(&mem)

	t0 := time.Now()
	dbErr := s.Pool.Ping(ctx)
	dbLatency := time.Since(t0)
	ps := s.Pool.Stat()
	var dbVersion string
	_ = s.Pool.QueryRow(ctx, `SELECT current_setting('server_version')`).Scan(&dbVersion)

	t1 := time.Now()
	redisErr := s.Redis.Ping(ctx).Err()
	redisLatency := time.Since(t1)
	rs := s.Redis.PoolStats()
	var redisVersion string
	if info, err := s.Redis.Info(ctx, "server").Result(); err == nil {
		for _, line := range strings.Split(info, "\n") {
			if v, ok := strings.CutPrefix(strings.TrimSpace(line), "redis_version:"); ok {
				redisVersion = v
			}
		}
	}
	t2 := time.Now()
	aiErr := s.AI.Ping(ctx)
	aiLatency := time.Since(t2)

	status := func(err error) string {
		if err != nil {
			return "down"
		}
		return "up"
	}
	errMsg := func(err error) string {
		if err != nil {
			return err.Error()
		}
		return ""
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"service": "campusbite-api", "version": s.Config.Version, "commit": s.Config.Commit, "go_version": runtime.Version(),
		"hostname": host, "pid": os.Getpid(), "started_at": s.started, "uptime_seconds": int(time.Since(s.started).Seconds()),
		"goroutines": runtime.NumGoroutine(), "heap_alloc_bytes": mem.HeapAlloc, "sys_bytes": mem.Sys, "gc_cycles": mem.NumGC,
		"ws_clients": s.Hub.Count(), "draining": s.draining.Load(),
		"dependencies": []map[string]any{
			{"name": "PostgreSQL", "kind": "database", "status": status(dbErr), "latency_ms": ms(dbLatency), "version": dbVersion, "error": errMsg(dbErr),
				"details": map[string]any{"total_conns": ps.TotalConns(), "idle_conns": ps.IdleConns(), "acquired_conns": ps.AcquiredConns(), "max_conns": ps.MaxConns()}},
			{"name": "Redis", "kind": "cache / pub-sub", "status": status(redisErr), "latency_ms": ms(redisLatency), "version": redisVersion, "error": errMsg(redisErr),
				"details": map[string]any{"total_conns": rs.TotalConns, "idle_conns": rs.IdleConns, "hits": rs.Hits, "misses": rs.Misses}},
			{"name": "Ollama · " + s.AI.ModelName(), "kind": "AI inference", "status": status(aiErr), "latency_ms": ms(aiLatency), "version": "", "error": errMsg(aiErr),
				"details": map[string]any{"base_url": s.Config.OllamaBaseURL}},
		},
	})
}

func ms(d time.Duration) float64 { return float64(d.Microseconds()) / 1000 }

func (s *Server) imageLibrary(w http.ResponseWriter, r *http.Request) {
	var images []string
	_ = fs.WalkDir(s.Assets, "images/dishes", func(p string, d fs.DirEntry, err error) error {
		if err == nil && !d.IsDir() && path.Ext(p) == ".webp" {
			images = append(images, "/assets/"+p)
		}
		return nil
	})
	if images == nil {
		images = []string{}
	}
	writeJSON(w, http.StatusOK, images)
}

func (s *Server) reset(w http.ResponseWriter, r *http.Request) {
	if !s.Config.DemoMode || r.Header.Get("X-Admin-Token") != s.Config.AdminToken {
		writeError(w, &service.Error{Status: http.StatusForbidden, Msg: "reset is disabled"})
		return
	}
	if err := s.Reset(r.Context()); err != nil {
		s.fail(w, r, err)
		return
	}
	s.App.Bus.Publish(r.Context(), "broadcast", "demo.reset", map[string]any{})
	writeJSON(w, http.StatusOK, map[string]string{"status": "reset"})
}

func nonNil[T any](v []T) []T {
	if v == nil {
		return []T{}
	}
	return v
}

func queryInt(r *http.Request, key string, def int) int {
	if v, err := strconv.Atoi(r.URL.Query().Get(key)); err == nil {
		return v
	}
	return def
}
