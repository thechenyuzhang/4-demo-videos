// Package config loads runtime configuration from environment variables.
package config

import (
	"os"
	"strconv"
	"strings"
	"time"
)

// Config holds every tunable of the API process. All values come from the
// environment so the same image runs in docker compose, Kubernetes and locally.
type Config struct {
	Addr            string
	DatabaseURL     string
	RedisURL        string
	JWTSecret       string
	JWTTTL          time.Duration
	CORSOrigins     []string
	OllamaBaseURL   string
	OllamaModel     string
	AIMaxSteps      int
	DemoMode        bool
	AdminToken      string
	PublicBaseURL   string
	ShutdownTimeout time.Duration
	LogLevel        string
	Version         string
	Commit          string
}

// Load reads the configuration, falling back to sensible local-dev defaults.
func Load() Config {
	return Config{
		Addr:            env("API_ADDR", ":4302"),
		DatabaseURL:     env("DATABASE_URL", "postgres://campusbite:campusbite@localhost:54330/campusbite?sslmode=disable"),
		RedisURL:        env("REDIS_URL", "redis://localhost:63790/0"),
		JWTSecret:       env("JWT_SECRET", "campusbite-local-dev-secret-change-me"),
		JWTTTL:          envDuration("JWT_TTL", 7*24*time.Hour),
		CORSOrigins:     strings.Split(env("CORS_ORIGINS", "*"), ","),
		OllamaBaseURL:   env("OLLAMA_BASE_URL", "http://localhost:11434"),
		OllamaModel:     env("OLLAMA_MODEL", "qwen3:4b-instruct-8k"),
		AIMaxSteps:      envInt("AI_MAX_STEPS", 5),
		DemoMode:        envBool("DEMO_MODE", true),
		AdminToken:      env("ADMIN_TOKEN", "campusbite-demo-admin"),
		PublicBaseURL:   env("PUBLIC_BASE_URL", ""),
		ShutdownTimeout: envDuration("SHUTDOWN_TIMEOUT", 15*time.Second),
		LogLevel:        env("LOG_LEVEL", "info"),
		Version:         env("APP_VERSION", "1.0.0"),
		Commit:          env("GIT_COMMIT", "dev"),
	}
}

func env(key, def string) string {
	if v, ok := os.LookupEnv(key); ok && v != "" {
		return v
	}
	return def
}

func envInt(key string, def int) int {
	if v, err := strconv.Atoi(os.Getenv(key)); err == nil {
		return v
	}
	return def
}

func envBool(key string, def bool) bool {
	if v, err := strconv.ParseBool(os.Getenv(key)); err == nil {
		return v
	}
	return def
}

func envDuration(key string, def time.Duration) time.Duration {
	if v, err := time.ParseDuration(os.Getenv(key)); err == nil {
		return v
	}
	return def
}
