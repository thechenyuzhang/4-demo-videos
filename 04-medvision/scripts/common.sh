# shellcheck shell=bash
# Shared helpers for setup.sh / dev.sh (sourced, not executed).

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND="$ROOT/backend"
WEB="$ROOT/web"
LOGS="$ROOT/.logs"
WEB_PORT=4400
API_PORT=4401
OLLAMA_BASE_URL="${OLLAMA_BASE_URL:-http://localhost:11434}"
# qwen3:4b-instruct with num_ctx 8192 baked in (tools/ollama) — the /v1 endpoint cannot pass num_ctx
CHAT_MODEL="${MEDVISION_CHAT_MODEL:-qwen3:4b-instruct-8k}"
OLLAMA_SETUP="$ROOT/../tools/ollama/setup.sh"
# PyTorch needs a native arm64 interpreter (the default python3 on this machine is x86_64).
ARM_PYTHON="${MEDVISION_PYTHON:-$HOME/.local/share/uv/python/cpython-3.12.9-macos-aarch64-none/bin/python3.12}"

c_cyan=$'\033[36m'; c_teal=$'\033[38;5;43m'; c_amber=$'\033[33m'; c_red=$'\033[31m'; c_dim=$'\033[2m'; c_off=$'\033[0m'
say()  { printf '%s▸%s %s\n' "$c_cyan" "$c_off" "$*"; }
ok()   { printf '%s✓%s %s\n' "$c_teal" "$c_off" "$*"; }
warn() { printf '%s!%s %s\n' "$c_amber" "$c_off" "$*"; }
die()  { printf '%s✗%s %s\n' "$c_red" "$c_off" "$*" >&2; exit 1; }

# SvelteKit 3 needs Node >= 22.17. Prefer the PATH node, else fall back to an nvm install.
use_node() {
  local check='const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=17)?0:1)'
  if command -v node >/dev/null 2>&1 && node -e "$check" 2>/dev/null; then return 0; fi
  local d
  for d in $(ls -d "$HOME"/.nvm/versions/node/v* 2>/dev/null | sort -rV); do
    if [ -x "$d/bin/node" ] && "$d/bin/node" -e "$check" 2>/dev/null; then
      export PATH="$d/bin:$PATH"
      return 0
    fi
  done
  die "需要 Node ≥ 22.17（SvelteKit 3）。请执行: nvm install 24"
}

port_pid() { lsof -nP -iTCP:"$1" -sTCP:LISTEN -t 2>/dev/null | head -1 || true; }
