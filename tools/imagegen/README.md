# Local image generation sidecar

A tiny **OpenAI Images API–compatible** server that runs **SDXL-Turbo** (diffusers) on Apple Silicon (`mps`). It is shared local infrastructure, like Ollama — the demo apps call it for AI cover images and seed photos, so nothing is sent to a paid cloud API.

```bash
tools/imagegen/run.sh        # start (idempotent; first run creates .venv and downloads ~7 GB weights)
tools/imagegen/run.sh stop   # stop
curl localhost:4500/health
```

```bash
curl -s localhost:4500/v1/images/generations -H 'content-type: application/json' \
  -d '{"prompt":"a bowl of mapo tofu, food photography, soft light","size":"512x512","seed":7}'
# → {"created": 1765161942, "data": [{"b64_json": "iVBORw0..."}]}
```

| field | default | notes |
|---|---|---|
| `prompt` | — | **English** works best; add style words |
| `size` | `512x512` | `512x512`, `768x512`, `512x768`, `768x768`, `1024x1024` |
| `n` | 1 | up to 4 |
| `seed` | random | deterministic output for seeds |
| `steps` | 4 | 1–8 (SDXL-Turbo is distilled; 1–4 is enough) |
| `negative_prompt` | — | optional |

Performance on an M2 Max: ~7 s for a 512² image at 4 steps (~4 s at 2 steps); requests are serialized.

Swap the model with `IMAGEGEN_MODEL=<hf id>` (any diffusers text-to-image pipeline). In production, point the apps' `IMAGE_API_BASE_URL` at any OpenAI-compatible images endpoint.
