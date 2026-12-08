#!/usr/bin/env bash
# 求索 Lumen · 本地开发脚本
#   ./dev.sh          启动全部服务（后端 4201 + 前端 4200），等待健康检查并预热 Ollama
#   ./dev.sh stop     停止全部服务
#   ./dev.sh restart  重启
#   ./dev.sh status   查看状态
#   ./dev.sh reset    把数据恢复到种子快照（需服务运行中）
#   ./dev.sh logs     跟随日志
# 本脚本不安装任何依赖；首次使用请先运行 ./setup.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOGS="$ROOT/.logs"
mkdir -p "$LOGS"

WEB_PORT=4200
API_PORT=4201
OLLAMA_BASE_URL="${OLLAMA_BASE_URL:-http://localhost:11434}"
CHAT_MODEL="${LUMEN_CHAT_MODEL:-qwen3:4b-instruct-8k}"
EMBED_MODEL="${LUMEN_EMBED_MODEL:-qwen3-embedding:0.6b}"
# Java: LUMEN_JAVA_HOME > an installed JDK 17 (macOS java_home) > JAVA_HOME > any JDK 17+
JAVA_HOME="${LUMEN_JAVA_HOME:-$(/usr/libexec/java_home -v 17 2>/dev/null || echo "${JAVA_HOME:-$(/usr/libexec/java_home -v 17+ 2>/dev/null || true)}")}"
export JAVA_HOME OLLAMA_BASE_URL LUMEN_CHAT_MODEL="$CHAT_MODEL" LUMEN_EMBED_MODEL="$EMBED_MODEL"
JAR="$ROOT/backend/target/lumen-research.jar"

c_dim=$'\033[2m'; c_ok=$'\033[32m'; c_warn=$'\033[33m'; c_err=$'\033[31m'; c_b=$'\033[1m'; c_0=$'\033[0m'
say()  { printf '%s\n' "${c_dim}[lumen]${c_0} $*"; }
ok()   { printf '%s\n' "${c_ok}✓${c_0} $*"; }
warn() { printf '%s\n' "${c_warn}!${c_0} $*"; }
die()  { printf '%s\n' "${c_err}✗${c_0} $*" >&2; exit 1; }

port_pids() { lsof -nP -t -iTCP:"$1" -sTCP:LISTEN 2>/dev/null || true; }

stop_port() {
  local name=$1 port=$2 pidfile="$LOGS/$1.pid"
  local pids
  pids="$( { [[ -f $pidfile ]] && cat "$pidfile"; port_pids "$port"; } | sort -u | tr '\n' ' ')"
  if [[ -n "${pids// /}" ]]; then
    # shellcheck disable=SC2086
    kill $pids 2>/dev/null || true
    for _ in $(seq 1 40); do [[ -z "$(port_pids "$port")" ]] && break; sleep 0.25; done
    # shellcheck disable=SC2086
    [[ -n "$(port_pids "$port")" ]] && kill -9 $(port_pids "$port") 2>/dev/null || true
    ok "$name 已停止"
  fi
  rm -f "$pidfile"
}

cmd_stop() {
  stop_port web "$WEB_PORT"
  stop_port api "$API_PORT"
}

needs_build() {
  [[ ! -f "$JAR" ]] && return 0
  [[ -n "$(find "$ROOT/backend/src" "$ROOT/backend/pom.xml" -newer "$JAR" -type f 2>/dev/null | head -1)" ]]
}

wait_http() {
  local url=$1 secs=$2
  for _ in $(seq 1 $((secs * 2))); do
    curl -sf -o /dev/null "$url" && return 0
    sleep 0.5
  done
  return 1
}

warmup() {
  if ! curl -sf -o /dev/null --max-time 2 "$OLLAMA_BASE_URL/api/version"; then
    warn "Ollama 未运行（$OLLAMA_BASE_URL）— 界面可用，AI 功能会提示离线。启动：ollama serve"
    return
  fi
  local tags; tags="$(curl -sf "$OLLAMA_BASE_URL/api/tags" || true)"
  for m in "$CHAT_MODEL" "$EMBED_MODEL"; do
    grep -q "\"$m\"" <<<"$tags" || warn "未找到模型 $m — 请运行 ./setup.sh（会调用 ../tools/ollama/setup.sh 创建共享模型标签）"
  done
  say "预热 Ollama 模型（num_ctx 与后端一致，避免重复加载）…"
  local t0=$SECONDS
  curl -sf -o /dev/null --max-time 180 "$OLLAMA_BASE_URL/api/generate" \
    -d "{\"model\":\"$CHAT_MODEL\",\"prompt\":\"你好\",\"stream\":false,\"keep_alive\":\"30m\",\"options\":{\"num_ctx\":8192,\"num_predict\":1}}" \
    && ok "$CHAT_MODEL 已就绪 ($((SECONDS - t0)) s)" || warn "$CHAT_MODEL 预热失败"
  t0=$SECONDS
  curl -sf -o /dev/null --max-time 120 "$OLLAMA_BASE_URL/api/embed" \
    -d "{\"model\":\"$EMBED_MODEL\",\"input\":\"warmup\",\"keep_alive\":\"30m\"}" \
    && ok "$EMBED_MODEL 已就绪 ($((SECONDS - t0)) s)" || warn "$EMBED_MODEL 预热失败"
}

cmd_start() {
  [[ -d "$ROOT/web/node_modules" ]] || die "前端依赖未安装，请先运行 ./setup.sh"
  [[ -x "$JAVA_HOME/bin/java" ]] || die "未找到 Java 17（JAVA_HOME=$JAVA_HOME）"

  if needs_build; then
    say "后端源码有更新，离线编译 jar…"
    (cd "$ROOT/backend" && ./mvnw -q -o -DskipTests package) >"$LOGS/build.log" 2>&1 \
      || die "编译失败，详见 .logs/build.log（首次使用请运行 ./setup.sh）"
    ok "后端编译完成"
  fi

  if [[ -n "$(port_pids "$API_PORT")" ]]; then
    ok "后端已在运行 (:$API_PORT)"
  else
    say "启动后端 Spring Boot (:$API_PORT)…"
    (cd "$ROOT" && LUMEN_DATA_DIR="$ROOT/data" exec nohup "$JAVA_HOME/bin/java" -XX:TieredStopAtLevel=1 -Xmx1g \
      -jar "$JAR" >"$LOGS/api.log" 2>&1 </dev/null) &
    echo $! >"$LOGS/api.pid"
  fi

  if [[ -n "$(port_pids "$WEB_PORT")" ]]; then
    ok "前端已在运行 (:$WEB_PORT)"
  else
    say "启动前端 Vite (:$WEB_PORT)…"
    (cd "$ROOT/web" && exec nohup ./node_modules/.bin/vite --port "$WEB_PORT" --strictPort >"$LOGS/web.log" 2>&1 </dev/null) &
    echo $! >"$LOGS/web.pid"
  fi

  wait_http "http://localhost:$API_PORT/api/health" 120 || die "后端启动超时，详见 .logs/api.log"
  ok "后端健康检查通过"
  wait_http "http://localhost:$WEB_PORT/" 60 || die "前端启动超时，详见 .logs/web.log"
  ok "前端已就绪"

  warmup

  local health; health="$(curl -sf "http://localhost:$API_PORT/api/health" || true)"
  echo
  printf '  %s求索 Lumen · AI 科研助手%s\n' "$c_b" "$c_0"
  printf '  前端   %shttp://localhost:%s%s\n' "$c_ok" "$WEB_PORT" "$c_0"
  printf '  后端   http://localhost:%s/api/health\n' "$API_PORT"
  printf '  状态   %s\n' "$health"
  printf '  日志   %s/.logs/{api,web}.log    停止：./dev.sh stop\n\n' "$ROOT"
}

cmd_status() {
  [[ -n "$(port_pids "$API_PORT")" ]] && ok "后端运行中 :$API_PORT $(curl -sf "http://localhost:$API_PORT/api/health" || true)" || warn "后端未运行"
  [[ -n "$(port_pids "$WEB_PORT")" ]] && ok "前端运行中 :$WEB_PORT" || warn "前端未运行"
  curl -sf -o /dev/null --max-time 2 "$OLLAMA_BASE_URL/api/version" && ok "Ollama 在线" || warn "Ollama 离线"
}

cmd_reset() {
  curl -sf -X POST "http://localhost:$API_PORT/api/admin/reset" && echo && ok "已恢复到种子快照" || die "重置失败（后端是否在运行？）"
}

case "${1:-start}" in
  start) cmd_start ;;
  stop) cmd_stop ;;
  restart) cmd_stop; cmd_start ;;
  status) cmd_status ;;
  reset) cmd_reset ;;
  logs) tail -n 50 -f "$LOGS/api.log" "$LOGS/web.log" ;;
  *) die "用法：./dev.sh [start|stop|restart|status|reset|logs]" ;;
esac
