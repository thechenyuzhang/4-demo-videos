#!/usr/bin/env bash
# 智影 MedVision — start / stop all services (installs nothing).
#   ./dev.sh          start FastAPI :4401 + SvelteKit :4400, wait until healthy, warm Ollama
#   ./dev.sh stop     stop both
#   ./dev.sh status   show what is running
#   ./dev.sh reset    restore the deterministic demo seed (server must be running)
#   MEDVISION_WEB_MODE=dev ./dev.sh   use the Vite dev server (HMR) instead of a production build
set -euo pipefail
source "$(dirname "$0")/scripts/common.sh"
mkdir -p "$LOGS"

ours() { # is PID one of this project's processes?
  local cmd
  cmd="$(ps -o command= -p "$1" 2>/dev/null || true)"
  [[ "$cmd" == *"medvision.api"* || "$cmd" == *"04-medvision"* || "$cmd" == *"vite"* ]]
}

stop_port() {
  local port=$1 name=$2 pid
  pid="$(port_pid "$port")"
  if [ -z "$pid" ]; then return 0; fi
  if ! ours "$pid"; then
    warn "端口 $port 被其他进程占用（pid $pid），未停止"
    return 0
  fi
  kill "$pid" 2>/dev/null || true
  for _ in $(seq 1 30); do
    [ -z "$(port_pid "$port")" ] && break
    sleep 0.2
  done
  [ -n "$(port_pid "$port")" ] && kill -9 "$pid" 2>/dev/null || true
  ok "已停止 $name (:$port)"
}

stop_all() {
  for f in "$LOGS"/api.pid "$LOGS"/web.pid; do
    [ -f "$f" ] && { kill "$(cat "$f")" 2>/dev/null || true; rm -f "$f"; }
  done
  stop_port $WEB_PORT "SvelteKit web"
  stop_port $API_PORT "FastAPI"
}

status() {
  local a w
  a="$(port_pid $API_PORT)"; w="$(port_pid $WEB_PORT)"
  [ -n "$a" ] && ok "FastAPI   :$API_PORT pid $a" || warn "FastAPI   :$API_PORT 未运行"
  [ -n "$w" ] && ok "SvelteKit :$WEB_PORT pid $w" || warn "SvelteKit :$WEB_PORT 未运行"
  curl -sf "http://127.0.0.1:$API_PORT/api/health" 2>/dev/null | head -c 400 && echo || true
}

wait_http() { # url timeout_s
  local url=$1 t=$2 i
  for i in $(seq 1 $((t * 2))); do
    curl -sf -o /dev/null "$url" && return 0
    sleep 0.5
  done
  return 1
}

# vite build; under heavy machine load the process occasionally lingers after the adapter has
# written the site, so stop waiting once "✔ done" is logged.
build_web() {
  ./node_modules/.bin/vite build </dev/null >"$LOGS/web-build.log" 2>&1 &
  local pid=$!
  while kill -0 "$pid" 2>/dev/null; do
    if grep -q "✔ done" "$LOGS/web-build.log" 2>/dev/null; then
      sleep 3
      kill "$pid" 2>/dev/null || true
      break
    fi
    sleep 1
  done
  wait "$pid" 2>/dev/null || true
  grep -q "✔ done" "$LOGS/web-build.log"
}

start() {
  [ -x "$BACKEND/.venv/bin/python" ] || die "未找到 backend/.venv — 先运行 ./setup.sh"
  [ -d "$WEB/node_modules" ] || die "未找到 web/node_modules — 先运行 ./setup.sh"
  use_node

  if [ -n "$(port_pid $API_PORT)" ] || [ -n "$(port_pid $WEB_PORT)" ]; then
    warn "检测到已有服务在运行，先停止…"
    stop_all
  fi

  # Ollama (local only). The app degrades gracefully if it is down, but warn loudly.
  if curl -sf "$OLLAMA_BASE_URL/api/tags" >/dev/null 2>&1; then
    ok "Ollama 在线 ($OLLAMA_BASE_URL)"
  else
    warn "Ollama 不可达 — 影像分析可用，Vision Agent 将提示离线（启动：ollama serve）"
  fi

  say "启动 FastAPI + PyTorch (MPS) → :$API_PORT（日志 .logs/api.log）"
  cd "$BACKEND"
  PYTORCH_ENABLE_MPS_FALLBACK=1 PYDANTIC_AI_NO_BANNER=1 nohup .venv/bin/python -W ignore \
    -m uvicorn medvision.api:app --host 127.0.0.1 --port $API_PORT </dev/null >"$LOGS/api.log" 2>&1 &
  echo $! >"$LOGS/api.pid"

  if [ "${MEDVISION_WEB_MODE:-build}" = "dev" ]; then
    say "启动 SvelteKit dev server → :$WEB_PORT（日志 .logs/web.log）"
    cd "$WEB"
    nohup ./node_modules/.bin/vite dev </dev/null >"$LOGS/web.log" 2>&1 &
    echo $! >"$LOGS/web.pid"
  else
    say "构建 SvelteKit（vite build，日志 .logs/web-build.log）"
    cd "$WEB"
    build_web || die "前端构建失败，见 .logs/web-build.log"
    say "启动 SvelteKit preview → :$WEB_PORT（日志 .logs/web.log）"
    nohup ./node_modules/.bin/vite preview </dev/null >"$LOGS/web.log" 2>&1 &
    echo $! >"$LOGS/web.pid"
  fi
  cd "$ROOT"

  wait_http "http://127.0.0.1:$API_PORT/api/health" 180 || die "API 启动超时，见 .logs/api.log"
  ok "API 健康：模型已加载并在 MPS 上完成预热"
  wait_http "http://127.0.0.1:$WEB_PORT/" 90 || die "Web 启动超时，见 .logs/web.log"
  ok "Web 就绪"

  if curl -sf "$OLLAMA_BASE_URL/api/tags" >/dev/null 2>&1; then
    say "预热 Ollama $CHAT_MODEL（首次加载约 10-20 s）…"
    # warm through the same OpenAI-compatible endpoint the agent uses, so the runner config matches
    if curl -sf -m 120 "$OLLAMA_BASE_URL/v1/chat/completions" -H 'content-type: application/json' \
      -d "{\"model\":\"$CHAT_MODEL\",\"messages\":[{\"role\":\"user\",\"content\":\"你好\"}],\"max_tokens\":1}" >/dev/null; then
      ok "Ollama 已预热"
    else
      warn "Ollama 预热失败（模型未就绪？运行 ../tools/ollama/setup.sh）"
    fi
  fi

  printf '\n  %s智影 MedVision%s  AI 医学影像分析智能体\n' "$c_cyan" "$c_off"
  printf '  Web  → %shttp://localhost:%s%s\n' "$c_teal" "$WEB_PORT" "$c_off"
  printf '  API  → %shttp://localhost:%s/api/health%s  ·  docs %shttp://localhost:%s/docs%s\n' "$c_teal" "$API_PORT" "$c_off" "$c_teal" "$API_PORT" "$c_off"
  printf '  %s停止：./dev.sh stop   重置演示数据：./dev.sh reset   仅供科研教学演示，非临床诊断%s\n\n' "$c_dim" "$c_off"
}

case "${1:-start}" in
  start) start ;;
  stop) stop_all ;;
  restart) stop_all; start ;;
  status) status ;;
  reset) curl -sf -X POST "http://127.0.0.1:$API_PORT/api/admin/reset" >/dev/null && ok "演示数据已重置" || die "API 未运行" ;;
  *) die "用法: ./dev.sh [start|stop|restart|status|reset]" ;;
esac
