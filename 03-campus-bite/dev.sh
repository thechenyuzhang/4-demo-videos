#!/usr/bin/env bash
# 食刻 CampusBite — run the whole local stack.
#
#   ./dev.sh          start Postgres + Redis (docker compose project "campusbite"), the Go API,
#                     the merchant console and the Expo student app (web); wait until healthy
#   ./dev.sh stop     stop the apps and the compose services (named volumes are kept)
#   ./dev.sh reset    restore the clean demo dataset (POST /api/v1/admin/reset)
#   ./dev.sh status   show what is running
#
# Installs nothing — run ./setup.sh once first. Logs go to .logs/.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"
LOGS="$ROOT/.logs"
BIN="$ROOT/.tools/bin/campusbite-api"
COMPOSE=(docker compose -p campusbite -f "$ROOT/deploy/docker-compose.yml")
OLLAMA="${OLLAMA_BASE_URL:-http://localhost:11434}"
MODEL="${OLLAMA_MODEL:-qwen3:4b-instruct-8k}"
ADMIN_TOKEN="${ADMIN_TOKEN:-campusbite-demo-admin}"
API_PORT=4302 MERCHANT_PORT=4301 MOBILE_PORT=4300
mkdir -p "$LOGS"

say() { printf '\033[1;38;5;209m▸\033[0m %s\n' "$*"; }
ok() { printf '\033[1;32m✓\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m!\033[0m %s\n' "$*"; }
die() { printf '\033[1;31m✗\033[0m %s\n' "$*" >&2; exit 1; }

listening() { lsof -nP -iTCP:"$1" -sTCP:LISTEN -t >/dev/null 2>&1; }

wait_http() { # url name timeout_s
  local url=$1 name=$2 timeout=${3:-90} i=0
  until curl -sf -o /dev/null "$url"; do
    i=$((i + 1))
    [ "$i" -ge "$timeout" ] && die "$name did not become healthy in ${timeout}s (see .logs/)"
    sleep 1
  done
  ok "$name is up"
}

stop_port() { # port name
  local pids
  pids=$(lsof -nP -iTCP:"$1" -sTCP:LISTEN -t 2>/dev/null || true)
  if [ -n "$pids" ]; then
    # shellcheck disable=SC2086
    kill $pids 2>/dev/null || true
    ok "stopped $2 (:$1)"
  fi
}

stop_pidfile() { # name
  local f="$LOGS/$1.pid"
  if [ -f "$f" ]; then
    pkill -P "$(cat "$f")" 2>/dev/null || true
    kill "$(cat "$f")" 2>/dev/null || true
    rm -f "$f"
  fi
}

start_deps() {
  docker info >/dev/null 2>&1 || die "Docker is not running"
  say "starting Postgres + Redis (compose project campusbite, ports 54330 / 63790)"
  "${COMPOSE[@]}" up -d postgres redis >/dev/null
  local i=0
  for c in campusbite-postgres campusbite-redis; do
    until [ "$(docker inspect -f '{{.State.Health.Status}}' "$c" 2>/dev/null)" = "healthy" ]; do
      i=$((i + 1)); [ "$i" -ge 90 ] && die "$c is not healthy"
      sleep 1
    done
  done
  ok "Postgres + Redis healthy"
}

ensure_images() {
  if node scripts/gen-images.mjs --check >/dev/null 2>&1; then return; fi
  warn "food photos missing — generating them once with the local image sidecar (tools/imagegen)"
  if ! curl -sf http://localhost:4500/health >/dev/null; then
    "$ROOT/../tools/imagegen/run.sh"
  fi
  node scripts/gen-images.mjs | tee "$LOGS/gen-images.log"
}

start_api() {
  if listening $API_PORT; then ok "API already running on :$API_PORT"; return; fi
  say "building Go API"
  (cd services/api && go build -o "$BIN" ./cmd/campusbite-api)
  say "starting API on :$API_PORT"
  POD_NAME="${POD_NAME:-campusbite-api-local}" OLLAMA_MODEL="$MODEL" OLLAMA_BASE_URL="$OLLAMA" nohup "$BIN" serve >>"$LOGS/api.log" 2>&1 &
  echo $! >"$LOGS/api.pid"
  wait_http "http://localhost:$API_PORT/readyz" "API" 60
}

start_merchant() {
  if listening $MERCHANT_PORT; then ok "merchant console already running on :$MERCHANT_PORT"; return; fi
  [ -d apps/merchant/node_modules ] || die "apps/merchant/node_modules missing — run ./setup.sh"
  say "starting merchant console (Vite) on :$MERCHANT_PORT"
  (cd apps/merchant && nohup npm run dev </dev/null >"$LOGS/merchant.log" 2>&1 & echo $! >"$LOGS/merchant.pid")
  wait_http "http://127.0.0.1:$MERCHANT_PORT/" "merchant console" 90
}

start_mobile() {
  if listening $MOBILE_PORT; then ok "student app already running on :$MOBILE_PORT"; return; fi
  [ -d apps/mobile/node_modules ] || die "apps/mobile/node_modules missing — run ./setup.sh"
  say "starting student app (Expo web) on :$MOBILE_PORT"
  (cd apps/mobile && BROWSER=none EXPO_NO_TELEMETRY=1 nohup npx expo start --web --port $MOBILE_PORT </dev/null >"$LOGS/mobile.log" 2>&1 & echo $! >"$LOGS/mobile.pid")
  wait_http "http://localhost:$MOBILE_PORT/" "student app" 180
  # Metro bundles lazily — request the bundle once so the first page load is fast.
  curl -sf -o /dev/null --max-time 300 "http://localhost:$MOBILE_PORT/" || true
}

warm_ollama() {
  if ! curl -sf "$OLLAMA/api/tags" >/dev/null; then
    warn "Ollama is not reachable at $OLLAMA — the AI 点餐助手 will be offline"
    return
  fi
  if ! curl -sf "$OLLAMA/api/tags" | grep -q "\"name\":\"$MODEL\""; then
    warn "model $MODEL not found — run ../tools/ollama/setup.sh"
    return
  fi
  # Same num_ctx as the API (8192) so every client shares one loaded runner.
  (curl -sf -o /dev/null --max-time 300 "$OLLAMA/api/generate" \
    -d "{\"model\":\"$MODEL\",\"keep_alive\":\"30m\",\"options\":{\"num_ctx\":8192}}" >/dev/null 2>&1 &) || true
  ok "warming $MODEL (num_ctx 8192) in the background"
}

cmd_start() {
  start_deps
  ensure_images
  start_api
  warm_ollama
  start_merchant
  start_mobile
  cat <<MSG

  🍜 食刻 CampusBite is running
     学生端 (Expo web)   http://localhost:$MOBILE_PORT        学号 2023010001 / campus123
     商家端 (console)    http://localhost:$MERCHANT_PORT        chuanxiang … shenye / merchant123
     API                 http://localhost:$API_PORT/docs   (/healthz /readyz /metrics /openapi.yaml)
     AI                  $MODEL via $OLLAMA
     logs                .logs/{api,merchant,mobile}.log      reset data: ./dev.sh reset   stop: ./dev.sh stop

MSG
}

cmd_stop() {
  stop_pidfile mobile; stop_port $MOBILE_PORT "student app"
  stop_pidfile merchant; stop_port $MERCHANT_PORT "merchant console"
  stop_pidfile api; stop_port $API_PORT "API"
  if docker info >/dev/null 2>&1; then
    "${COMPOSE[@]}" down >/dev/null 2>&1 && ok "compose services stopped (volumes kept)"
  fi
}

cmd_reset() {
  curl -sf -X POST -H "X-Admin-Token: $ADMIN_TOKEN" "http://localhost:$API_PORT/api/v1/admin/reset" >/dev/null \
    && ok "demo data restored" || die "reset failed — is the API running?"
}

cmd_status() {
  for p in $MOBILE_PORT:student-app $MERCHANT_PORT:merchant $API_PORT:api; do
    if listening "${p%%:*}"; then ok "${p#*:} :${p%%:*}"; else warn "${p#*:} :${p%%:*} not running"; fi
  done
  "${COMPOSE[@]}" ps 2>/dev/null || true
}

case "${1:-start}" in
  start) cmd_start ;;
  stop) cmd_stop ;;
  restart) cmd_stop; cmd_start ;;
  reset) cmd_reset ;;
  status) cmd_status ;;
  *) echo "usage: $0 [start|stop|restart|reset|status]"; exit 2 ;;
esac
