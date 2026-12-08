#!/usr/bin/env bash
# 同频 Vibe — start / stop everything the app needs.
#
#   ./dev.sh            production server (next build if sources changed, then next start) on :4100
#   ./dev.sh dev        hot-reload dev server (next dev) on :4100
#   ./dev.sh stop       stop the web server (the shared imagegen sidecar and Ollama are left running)
#   ./dev.sh status     health summary
#
# Installs nothing — run ./setup.sh once first. Logs go to .logs/.
set -euo pipefail
cd "$(dirname "$0")"

PORT=4100
URL="http://localhost:$PORT"
OLLAMA="${OLLAMA_BASE_URL:-http://localhost:11434}"
CHAT_MODEL="${CHAT_MODEL:-qwen3:4b-instruct-8k}"
EMBED_MODEL="${EMBED_MODEL:-qwen3-embedding:0.6b}"
IMAGEGEN_RUN="../tools/imagegen/run.sh"
LOGS=.logs
PIDFILE="$LOGS/web.pid"
mkdir -p "$LOGS"

ok()   { printf "  \033[32m✓\033[0m %s\n" "$*"; }
warn() { printf "  \033[33m!\033[0m %s\n" "$*"; }
step() { printf "\033[1m› %s\033[0m\n" "$*"; }

is_running() { [[ -f "$PIDFILE" ]] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; }

stop_web() {
  if is_running; then
    local pid; pid="$(cat "$PIDFILE")"
    pkill -TERM -P "$pid" 2>/dev/null || true
    kill -TERM "$pid" 2>/dev/null || true
    for _ in $(seq 1 20); do kill -0 "$pid" 2>/dev/null || break; sleep 0.25; done
    kill -KILL "$pid" 2>/dev/null || true
    ok "web server stopped (pid $pid)"
  else
    warn "web server not running"
  fi
  rm -f "$PIDFILE"
  # Anything of ours still bound to the port (e.g. an orphaned next-server child)?
  for p in $(lsof -ti "tcp:$PORT" -sTCP:LISTEN 2>/dev/null || true); do
    if [[ "$(lsof -a -p "$p" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p')" == "$PWD" ]]; then kill -TERM "$p" 2>/dev/null || true; fi
  done
}

status() {
  if curl -sf "$URL/api/health" 2>/dev/null; then echo; else warn "web server not responding on $URL"; fi
}

case "${1:-start}" in
  stop) step "停止 同频 Vibe"; stop_web; exit 0 ;;
  status) status; exit 0 ;;
  start | prod | dev) MODE="${1:-start}" ;;
  *) echo "usage: ./dev.sh [start|dev|stop|status]"; exit 1 ;;
esac

[[ -d node_modules ]] || { echo "node_modules 不存在，请先运行 ./setup.sh"; exit 1; }
[[ -f data/vibe.db ]] || { echo "数据库不存在，请先运行 ./setup.sh"; exit 1; }

if is_running; then
  warn "already running (pid $(cat "$PIDFILE")) — ./dev.sh stop first to restart"
  status; exit 0
fi
if lsof -ti "tcp:$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "端口 $PORT 已被其他进程占用：" && lsof -i "tcp:$PORT" -sTCP:LISTEN && exit 1
fi

# ── 1. local AI: Ollama (warm the models in the background) ─────────────────────────────────
step "本地 AI"
WARM_PID=""
if curl -sf "$OLLAMA/api/tags" >/dev/null; then
  ok "Ollama at $OLLAMA"
  (
    curl -sf "$OLLAMA/api/generate" -d "{\"model\":\"$CHAT_MODEL\",\"prompt\":\"你好\",\"stream\":false,\"keep_alive\":\"60m\",\"options\":{\"num_predict\":1}}" >/dev/null
    curl -sf "$OLLAMA/api/embed" -d "{\"model\":\"$EMBED_MODEL\",\"input\":[\"warm up\"],\"keep_alive\":\"60m\"}" >/dev/null
  ) >"$LOGS/warmup.log" 2>&1 &
  WARM_PID=$!
else
  warn "Ollama 未运行 ($OLLAMA) — AI 功能会显示友好错误提示，其余功能正常"
fi

# ── 2. image sidecar (shared, idempotent) ──────────────────────────────────────────────────
if [[ -x "$IMAGEGEN_RUN" ]]; then
  "$IMAGEGEN_RUN" >"$LOGS/imagegen.log" 2>&1 && ok "imagegen sidecar on :4500" || warn "imagegen 未能启动（见 $LOGS/imagegen.log）— AI 封面不可用"
else
  warn "未找到 $IMAGEGEN_RUN — AI 封面 / 头像生成不可用"
fi

# ── 3. web server ──────────────────────────────────────────────────────────────────────────
NEXT="node node_modules/next/dist/bin/next"
if [[ "$MODE" == "dev" ]]; then
  step "启动 next dev (:$PORT)"
  nohup $NEXT dev -p "$PORT" >"$LOGS/web.log" 2>&1 &
else
  if [[ ! -f .next/BUILD_ID ]] || [[ -n "$(find src public next.config.ts package.json -newer .next/BUILD_ID -print -quit 2>/dev/null)" ]]; then
    step "构建 (next build) → $LOGS/build.log"
    if ! $NEXT build >"$LOGS/build.log" 2>&1; then tail -40 "$LOGS/build.log"; echo "构建失败"; exit 1; fi
    ok "build done"
  fi
  step "启动 next start (:$PORT)"
  nohup $NEXT start -p "$PORT" >"$LOGS/web.log" 2>&1 &
fi
echo $! >"$PIDFILE"

printf "  等待健康检查"
for i in $(seq 1 120); do
  if curl -sf "$URL/api/health" >/dev/null 2>&1; then printf " \033[32m✓\033[0m\n"; break; fi
  if ! is_running; then echo; tail -30 "$LOGS/web.log"; echo "web server exited — see $LOGS/web.log"; exit 1; fi
  printf "."; sleep 1
  [[ $i == 120 ]] && { echo " timeout — see $LOGS/web.log"; exit 1; }
done
# Compile / prime the main routes so the first click is instant (dev mode compiles on demand).
for path in /login /api/health; do curl -s -o /dev/null "$URL$path" || true; done

if [[ -n "$WARM_PID" ]]; then
  printf "  预热模型 %s / %s" "$CHAT_MODEL" "$EMBED_MODEL"
  wait "$WARM_PID" && printf " \033[32m✓\033[0m\n" || printf " (跳过)\n"
fi

echo
printf "\033[1m同频 Vibe 已启动\033[0m\n"
echo "  App        $URL            (登录页可一键选择种子用户)"
echo "  Health     $URL/api/health"
echo "  Reset      curl -X POST $URL/api/admin/reset"
echo "  Logs       $LOGS/web.log"
echo "  Stop       ./dev.sh stop"
