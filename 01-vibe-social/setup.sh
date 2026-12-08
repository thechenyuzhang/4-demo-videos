#!/usr/bin/env bash
# 同频 Vibe — first-time setup: install dependencies, create the SQLite DB, seed the demo data.
# Safe to re-run; re-seeding restores the deterministic demo state.
set -euo pipefail
cd "$(dirname "$0")"

bold() { printf "\033[1m%s\033[0m\n" "$*"; }

bold "› 检查 Node.js"
node -e 'const [maj]=process.versions.node.split(".").map(Number); if (maj < 20) { console.error("需要 Node 20+ (当前 " + process.version + ")"); process.exit(1) }'
echo "  node $(node -v) · npm $(npm -v)"

bold "› 安装依赖 (npm install)"
npm install --no-audit --no-fund

bold "› 初始化数据库 + 种子数据 (data/vibe.db)"
# Embeddings for the seed are cached in src/db/seed/embeddings.json and seed images are committed
# under public/seed/, so seeding works offline. Missing embeddings are computed via local Ollama.
npm run --silent db:seed

if [[ "${SKIP_PLAYWRIGHT:-0}" != "1" ]]; then
  bold "› 安装 Playwright Chromium（用于 demo 录制 / UI 测试，可设 SKIP_PLAYWRIGHT=1 跳过）"
  npx --no-install playwright install chromium || echo "  (跳过：Playwright 浏览器安装失败，不影响应用本身)"
fi

bold "› 准备本地 AI 模型（Ollama：qwen3:4b-instruct-8k + qwen3-embedding:0.6b）"
../tools/ollama/setup.sh || echo "  ! Ollama 未就绪：请先启动 Ollama 后重新运行 ../tools/ollama/setup.sh"

bold "✓ 完成。启动：./dev.sh   （停止：./dev.sh stop）"
