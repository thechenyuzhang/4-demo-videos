#!/usr/bin/env bash
# 求索 Lumen · 首次安装：前端依赖 + 后端编译 + 种子数据（8 篇 arXiv 论文、6 篇笔记、1 段示例对话）
# 需要：Node ≥ 22、Java 17、本地 Ollama（qwen3:4b-instruct-8k + qwen3-embedding:0.6b，由 ../tools/ollama/setup.sh 准备）、可访问 arXiv
# 全部 AI 推理在本地 Ollama 完成，不调用任何付费 / 云端模型服务。
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOGS="$ROOT/.logs"; mkdir -p "$LOGS" "$ROOT/data"
API_PORT=4201
OLLAMA_BASE_URL="${OLLAMA_BASE_URL:-http://localhost:11434}"
CHAT_MODEL="${LUMEN_CHAT_MODEL:-qwen3:4b-instruct-8k}"
EMBED_MODEL="${LUMEN_EMBED_MODEL:-qwen3-embedding:0.6b}"
# Java: LUMEN_JAVA_HOME > an installed JDK 17 (macOS java_home) > JAVA_HOME > any JDK 17+
JAVA_HOME="${LUMEN_JAVA_HOME:-$(/usr/libexec/java_home -v 17 2>/dev/null || echo "${JAVA_HOME:-$(/usr/libexec/java_home -v 17+ 2>/dev/null || true)}")}"
export JAVA_HOME

step() { printf '\n\033[1m▸ %s\033[0m\n' "$*"; }
die()  { printf '\033[31m✗ %s\033[0m\n' "$*" >&2; exit 1; }

step "检查环境"
command -v node >/dev/null || die "需要 Node.js ≥ 22"
command -v npm >/dev/null || die "需要 npm"
[[ -x "$JAVA_HOME/bin/java" ]] || die "需要 Java 17（设置 JAVA_HOME 或 LUMEN_JAVA_HOME）"
echo "node $(node -v) · java $("$JAVA_HOME/bin/java" -version 2>&1 | head -1)"
curl -sf -o /dev/null --max-time 3 "$OLLAMA_BASE_URL/api/version" || die "Ollama 未运行（$OLLAMA_BASE_URL），请先 ollama serve"
SHARED_OLLAMA_SETUP="$ROOT/../tools/ollama/setup.sh"
if [[ -f "$SHARED_OLLAMA_SETUP" ]]; then
  # 共享脚本（幂等）：拉取 qwen3:4b-instruct / qwen3-embedding:0.6b，并创建 num_ctx 8192 的 qwen3:4b-instruct-8k 标签
  OLLAMA_BASE_URL="$OLLAMA_BASE_URL" bash "$SHARED_OLLAMA_SETUP"
fi
TAGS="$(curl -sf "$OLLAMA_BASE_URL/api/tags")"
for m in "$CHAT_MODEL" "$EMBED_MODEL"; do
  if ! grep -q "\"$m\"" <<<"$TAGS"; then
    command -v ollama >/dev/null || die "缺少模型 $m，请运行：ollama pull $m"
    echo "拉取本地模型 $m …"; ollama pull "$m"
  fi
done

step "安装前端依赖 (npm)"
(cd "$ROOT/web" && npm install --no-audit --no-fund)

step "编译后端 (Maven Wrapper)"
(cd "$ROOT/backend" && ./mvnw -q -DskipTests package)

step "写入种子数据（首次约 3-6 分钟：下载 PDF → 解析 → 切块 → 向量化 → 概念抽取）"
STARTED=0
if ! curl -sf -o /dev/null "http://localhost:$API_PORT/api/health"; then
  (cd "$ROOT" && LUMEN_DATA_DIR="$ROOT/data" exec nohup "$JAVA_HOME/bin/java" -XX:TieredStopAtLevel=1 -Xmx1g \
    -jar "$ROOT/backend/target/lumen-research.jar" >"$LOGS/api.log" 2>&1 </dev/null) &
  echo $! >"$LOGS/api.pid"
  STARTED=1
  for _ in $(seq 1 240); do curl -sf -o /dev/null "http://localhost:$API_PORT/api/health" && break; sleep 0.5; done
fi
curl -sfN -X POST "http://localhost:$API_PORT/api/admin/seed" | sed -n 's/^data:\s*//p' | python3 -u -c '
import json, sys
for line in sys.stdin:
    try:
        d = json.loads(line)
    except Exception:
        continue
    print("  " + (d.get("text") or ("完成：%s 篇论文" % d["papers"] if "papers" in d else json.dumps(d, ensure_ascii=False))), flush=True)
'
if [[ $STARTED == 1 ]]; then
  kill "$(cat "$LOGS/api.pid")" 2>/dev/null || true
  rm -f "$LOGS/api.pid"
fi

step "完成 ✓  运行 ./dev.sh 启动，打开 http://localhost:4200"
