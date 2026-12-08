#!/usr/bin/env bash
# 食刻 CampusBite — first-time setup: dependencies, local models, database + demo seed.
# Everything runs locally ($0): Docker for Postgres/Redis, Ollama for the AI assistant.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"
BIN="$ROOT/.tools/bin/campusbite-api"
COMPOSE=(docker compose -p campusbite -f "$ROOT/deploy/docker-compose.yml")
mkdir -p .logs .tools/bin

say() { printf '\033[1;38;5;209m▸\033[0m %s\n' "$*"; }
ok() { printf '\033[1;32m✓\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m!\033[0m %s\n' "$*"; }

for tool in go node npm docker curl; do
  command -v "$tool" >/dev/null || { echo "✗ $tool is required"; exit 1; }
done

say "local models (Ollama): qwen3:4b-instruct-8k"
if [ -x "$ROOT/../tools/ollama/setup.sh" ]; then
  "$ROOT/../tools/ollama/setup.sh" || warn "Ollama setup failed — the AI 点餐助手 stays offline until it succeeds"
else
  warn "../tools/ollama/setup.sh not found — create qwen3:4b-instruct-8k (num_ctx 8192) manually"
fi

say "Go API: download modules + build"
(cd services/api && go mod download && go build -o "$BIN" ./cmd/campusbite-api)
ok "built $BIN"

say "merchant console: npm ci"
(cd apps/merchant && npm ci --no-audit --no-fund)
say "student app (Expo): npm ci"
(cd apps/mobile && npm ci --no-audit --no-fund)

say "Postgres + Redis (docker compose project campusbite)"
"${COMPOSE[@]}" up -d postgres redis >/dev/null
for c in campusbite-postgres campusbite-redis; do
  for _ in $(seq 1 90); do
    [ "$(docker inspect -f '{{.State.Health.Status}}' "$c" 2>/dev/null)" = "healthy" ] && break
    sleep 1
  done
done
ok "databases healthy"

say "migrate + seed demo data (6 shops · 60+ dishes · students · 2 weeks of orders)"
"$BIN" migrate
"$BIN" seed
ok "seeded"

if ! node scripts/gen-images.mjs --check; then
  warn "food photos missing — ./dev.sh generates them once with the local image sidecar"
fi

cat <<'MSG'

  ✓ setup complete — start everything with ./dev.sh
    (the demo recorder additionally needs: cd ../tools/demo-recorder && npm install)
MSG
