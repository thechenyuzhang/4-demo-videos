#!/usr/bin/env bash
# Pull the shared local models and create the 8K-context chat tag every demo app uses. Idempotent.
set -euo pipefail
cd "$(dirname "$0")"
OLLAMA="${OLLAMA_BASE_URL:-http://localhost:11434}"
if ! curl -sf "$OLLAMA/api/tags" >/dev/null; then
  echo "✗ Ollama is not running at $OLLAMA — install/start it first (https://ollama.com)"; exit 1
fi
have() { curl -sf "$OLLAMA/api/tags" | grep -q "\"name\":\"$1\""; }
for m in qwen3:4b-instruct qwen3-embedding:0.6b; do
  have "$m" || { echo "pulling $m…"; ollama pull "$m"; }
done
if ! have "qwen3:4b-instruct-8k"; then
  echo "creating qwen3:4b-instruct-8k (num_ctx 8192)…"
  ollama create qwen3:4b-instruct-8k -f Modelfile.qwen3-4b-instruct-8k >/dev/null 2>&1
fi
echo "✓ Ollama models ready: qwen3:4b-instruct-8k (chat) · qwen3-embedding:0.6b (embeddings)"
