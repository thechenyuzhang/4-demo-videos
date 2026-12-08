// Command campusbite-api is the CampusBite backend: REST + WebSocket API,
// AI ordering assistant, migrations and demo seeding in one static binary.
//
//	campusbite-api [serve]     start the HTTP server (default)
//	campusbite-api migrate     apply database migrations and exit
//	campusbite-api seed        reset the database to the deterministic demo dataset
//	campusbite-api healthcheck probe /healthz (for distroless HEALTHCHECK)
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"runtime"
	"syscall"
	"time"
	_ "time/tzdata"

	"github.com/jackc/pgx/v5/pgxpool"

	apispec "campusbite/api/api"
	"campusbite/api/assets"
	"campusbite/api/internal/ai"
	"campusbite/api/internal/auth"
	"campusbite/api/internal/cache"
	"campusbite/api/internal/config"
	"campusbite/api/internal/httpapi"
	"campusbite/api/internal/metrics"
	"campusbite/api/internal/migrations"
	"campusbite/api/internal/platform"
	"campusbite/api/internal/ratelimit"
	"campusbite/api/internal/realtime"
	"campusbite/api/internal/seed"
	"campusbite/api/internal/service"
	"campusbite/api/internal/store"
)

func main() {
	cmd := "serve"
	if len(os.Args) > 1 {
		cmd = os.Args[1]
	}
	cfg := config.Load()
	log := platform.NewLogger(cfg.LogLevel)
	slog.SetDefault(log)

	var err error
	switch cmd {
	case "serve":
		err = serve(cfg, log)
	case "migrate":
		err = withDB(cfg, log, func(ctx context.Context, pool *pgxpool.Pool) error { return migrations.Up(ctx, pool, log) })
	case "seed", "reset":
		err = withDB(cfg, log, func(ctx context.Context, pool *pgxpool.Pool) error {
			if err := migrations.Up(ctx, pool, log); err != nil {
				return err
			}
			rdb, err := platform.OpenRedis(ctx, cfg.RedisURL)
			if err != nil {
				return err
			}
			defer rdb.Close()
			return seed.Reset(ctx, pool, rdb, log, time.Now())
		})
	case "healthcheck":
		err = healthcheck(cfg)
	default:
		err = fmt.Errorf("unknown command %q (serve|migrate|seed|healthcheck)", cmd)
	}
	if err != nil {
		log.Error("fatal", "cmd", cmd, "err", err)
		os.Exit(1)
	}
}

func withDB(cfg config.Config, log *slog.Logger, fn func(context.Context, *pgxpool.Pool) error) error {
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()
	pool, err := platform.OpenPostgres(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()
	return fn(ctx, pool)
}

func healthcheck(cfg config.Config) error {
	addr := cfg.Addr
	if addr[0] == ':' {
		addr = "127.0.0.1" + addr
	}
	client := &http.Client{Timeout: 3 * time.Second}
	resp, err := client.Get("http://" + addr + "/healthz")
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("healthz status %d", resp.StatusCode)
	}
	return nil
}

func serve(cfg config.Config, log *slog.Logger) error {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := platform.OpenPostgres(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()
	rdb, err := platform.OpenRedis(ctx, cfg.RedisURL)
	if err != nil {
		return err
	}
	defer rdb.Close()

	if os.Getenv("AUTO_MIGRATE") != "false" {
		if err := migrations.Up(ctx, pool, log); err != nil {
			return err
		}
	}
	var merchants int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM merchants`).Scan(&merchants); err != nil {
		return err
	}
	if merchants == 0 && os.Getenv("SEED_ON_EMPTY") != "false" {
		log.Info("empty database: loading demo dataset")
		if err := seed.Reset(ctx, pool, rdb, log, time.Now()); err != nil {
			return err
		}
	}

	m := metrics.New()
	m.BuildInfo.WithLabelValues(cfg.Version, cfg.Commit, runtime.Version()).Set(1)
	bus := realtime.NewBus(rdb, log, m)
	hub := realtime.NewHub(rdb, log, m)
	app := &service.App{Store: store.New(pool), Cache: cache.New(rdb, m), Bus: bus, Redis: rdb, Metrics: m, Log: log, Now: time.Now}
	assistant, err := ai.New(ctx, app, ai.Config{BaseURL: cfg.OllamaBaseURL, Model: cfg.OllamaModel, MaxSteps: cfg.AIMaxSteps}, log, m)
	if err != nil {
		return err
	}

	hubCtx, cancelHub := context.WithCancel(context.Background())
	go hub.Run(hubCtx)
	go func() {
		wctx, cancel := context.WithTimeout(ctx, 2*time.Minute)
		defer cancel()
		if err := assistant.WarmUp(wctx); err != nil {
			log.Warn("ollama warm-up failed (AI assistant will retry on demand)", "err", err)
		} else {
			log.Info("ollama model warm", "model", cfg.OllamaModel)
		}
	}()

	srv := httpapi.New(httpapi.Deps{
		Config: cfg, App: app, AI: assistant, Auth: auth.NewIssuer(cfg.JWTSecret, cfg.JWTTTL), Hub: hub,
		Limiter: ratelimit.New(rdb), Metrics: m, Log: log, Pool: pool, Redis: rdb, Assets: assets.FS, OpenAPI: apispec.OpenAPI,
		Reset: func(ctx context.Context) error { return seed.Reset(ctx, pool, rdb, log, time.Now()) },
	})
	httpSrv := &http.Server{
		Addr:              cfg.Addr,
		Handler:           srv.Router(),
		ReadHeaderTimeout: 10 * time.Second,
		IdleTimeout:       120 * time.Second,
	}
	httpSrv.RegisterOnShutdown(cancelHub)

	errCh := make(chan error, 1)
	go func() {
		log.Info("campusbite api listening", "addr", cfg.Addr, "version", cfg.Version, "demo_mode", cfg.DemoMode)
		if err := httpSrv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errCh <- err
		}
		close(errCh)
	}()

	select {
	case err := <-errCh:
		return err
	case <-ctx.Done():
	}

	// Graceful shutdown: fail readiness first so the load balancer drains us,
	// then stop accepting connections and wait for in-flight requests.
	log.Info("shutdown signal received, draining")
	srv.Drain()
	if d, err := time.ParseDuration(os.Getenv("SHUTDOWN_DRAIN_DELAY")); err == nil && d > 0 {
		time.Sleep(d)
	}
	sctx, cancel := context.WithTimeout(context.Background(), cfg.ShutdownTimeout)
	defer cancel()
	if err := httpSrv.Shutdown(sctx); err != nil {
		log.Error("http shutdown", "err", err)
	}
	cancelHub()
	log.Info("shutdown complete")
	return nil
}
