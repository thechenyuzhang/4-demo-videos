#!/usr/bin/env bash
# Start (or stop) the local image-generation sidecar on :4500. Idempotent.
set -euo pipefail
cd "$(dirname "$0")"
PORT="${IMAGEGEN_PORT:-4500}"
PY_ARM64="$HOME/.local/share/uv/python/cpython-3.12.9-macos-aarch64-none/bin/python3.12"

if [[ "${1:-}" == "stop" ]]; then
  [[ -f .logs/server.pid ]] && kill "$(cat .logs/server.pid)" 2>/dev/null && echo "imagegen stopped" || echo "imagegen not running"
  rm -f .logs/server.pid
  exit 0
fi

if curl -sf "http://localhost:$PORT/health" >/dev/null; then
  echo "imagegen already running on :$PORT"; exit 0
fi

if [[ ! -x .venv/bin/python ]]; then
  echo "creating venv…"
  # PyTorch needs a native arm64 interpreter on Apple Silicon; uv installs one if it is missing.
  if [[ -z "${IMAGEGEN_PYTHON:-}" && ! -x "$PY_ARM64" ]]; then uv python install cpython-3.12.9-macos-aarch64-none; fi
  uv venv --python "${IMAGEGEN_PYTHON:-$PY_ARM64}" .venv
  VIRTUAL_ENV=.venv uv pip install -r requirements.txt
fi

mkdir -p .logs
nohup .venv/bin/python -m uvicorn server:app --host 127.0.0.1 --port "$PORT" > .logs/server.log 2>&1 &
echo $! > .logs/server.pid
echo -n "starting imagegen on :$PORT (first run downloads ~7 GB of SDXL-Turbo weights)"
for _ in $(seq 1 900); do
  if curl -sf "http://localhost:$PORT/health" >/dev/null; then echo " ✓ ready"; exit 0; fi
  if ! kill -0 "$(cat .logs/server.pid)" 2>/dev/null; then echo " ✗ crashed — see tools/imagegen/.logs/server.log"; exit 1; fi
  sleep 2; echo -n "."
done
echo " ✗ timeout"; exit 1
