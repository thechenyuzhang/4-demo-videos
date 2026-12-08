#!/usr/bin/env bash
# 智影 MedVision — first-time setup.
#   ./setup.sh            install deps, download datasets, build caches (uses committed models)
#   ./setup.sh --retrain  additionally retrain all 4 classifiers + router on MPS (~35-45 min)
#   ./setup.sh --no-data  skip dataset downloads (UI works; similar-case thumbnails need data)
set -euo pipefail
source "$(dirname "$0")/scripts/common.sh"

RETRAIN=0; DATA=1
for a in "$@"; do
  case "$a" in
    --retrain) RETRAIN=1 ;;
    --no-data) DATA=0 ;;
    *) die "unknown option $a" ;;
  esac
done
mkdir -p "$LOGS" "$ROOT/data"

# ── 1. Python (arm64) + uv ────────────────────────────────────────────────
command -v uv >/dev/null || die "需要 uv：curl -LsSf https://astral.sh/uv/install.sh | sh"
if [ ! -x "$ARM_PYTHON" ]; then
  say "安装 arm64 CPython 3.12（PyTorch MPS 需要原生解释器）"
  uv python install cpython-3.12.9-macos-aarch64-none
fi
[ "$("$ARM_PYTHON" -c 'import platform;print(platform.machine())')" = "arm64" ] || die "$ARM_PYTHON 不是 arm64 解释器"
cd "$BACKEND"
if [ ! -x .venv/bin/python ] || [ "$(.venv/bin/python -c 'import platform;print(platform.machine())')" != "arm64" ]; then
  say "创建 backend/.venv（arm64）"
  rm -rf .venv
  uv venv --python "$ARM_PYTHON" .venv >/dev/null
fi
say "uv sync（PyTorch · timm · FastAPI · Pydantic AI …）"
UV_PYTHON=.venv/bin/python uv sync --quiet
.venv/bin/python -c "import torch;assert torch.backends.mps.is_available();print('torch', torch.__version__, '· mps ok')" \
  || warn "MPS 不可用 — 推理将回退到 CPU"
ok "Python 环境就绪"

# ── 2. Web (SvelteKit 3 · Node >= 22.17) ──────────────────────────────────
use_node
say "npm install（node $(node -v)）"
(cd "$WEB" && npm install --no-fund --no-audit --loglevel=error)
ok "前端依赖就绪"

# ── 3. Datasets (public, no auth) ─────────────────────────────────────────
if [ "$DATA" = 1 ]; then
  say "下载数据集：MedMNIST+ (Zenodo) + Brain Tumor MRI (HF)，约 1.3 GB，可断点续传"
  .venv/bin/python -W ignore scripts/prepare_data.py
  ok "数据集就绪 → data/raw, data/cache"
fi

# ── 4. Models ─────────────────────────────────────────────────────────────
if [ "$RETRAIN" = 1 ]; then
  for t in pneumonia brain derma blood; do
    say "训练 $t（日志 .logs/train_$t.log）"
    .venv/bin/python -W ignore scripts/train.py --task "$t" >"$LOGS/train_$t.log" 2>&1 \
      || die "训练 $t 失败，见 .logs/train_$t.log"
    grep -E "^(TEST|INDEX)" "$LOGS/train_$t.log" || true
  done
  say "训练模态路由器"
  .venv/bin/python -W ignore scripts/train_router.py >"$LOGS/train_router.log" 2>&1 || die "路由器训练失败"
  grep -E "^ROUTER" "$LOGS/train_router.log" || true
  .venv/bin/python -W ignore scripts/make_samples.py
elif [ "$DATA" = 1 ]; then
  say "重建相似病例图像缓存（来自已提交的 models/*/index.npz）"
  .venv/bin/python -W ignore scripts/build_index.py --task all --cases-only
fi
for t in pneumonia brain derma blood; do
  [ -f "$ROOT/models/$t/weights.safetensors" ] || warn "缺少 models/$t 权重 — 运行 ./setup.sh --retrain"
done
[ -f "$ROOT/models/router.json" ] || warn "缺少 models/router.json — 运行 backend/scripts/train_router.py"

# ── 5. Ollama models (shared repo script: pulls qwen3:4b-instruct and creates the 8K-context tag) ─
if [ -f "$OLLAMA_SETUP" ]; then
  bash "$OLLAMA_SETUP" || warn "Ollama 模型准备失败 — Vision Agent 需要本地 Ollama + $CHAT_MODEL"
elif curl -sf "$OLLAMA_BASE_URL/api/tags" | grep -q "\"$CHAT_MODEL\""; then
  ok "Ollama 模型 $CHAT_MODEL 已就绪"
else
  warn "未找到 tools/ollama/setup.sh，且 Ollama 中没有 $CHAT_MODEL — Vision Agent 将不可用"
fi

ok "完成。启动：./dev.sh   停止：./dev.sh stop"
