# Shared local LLM (Ollama)

All four demos use the same two local models through Ollama on `:11434`, so no paid API is involved:

| use | tag | notes |
|---|---|---|
| chat, tool calling, structured output | `qwen3:4b-instruct-8k` | `qwen3:4b-instruct` with `num_ctx 8192` |
| embeddings (1024-dim) | `qwen3-embedding:0.6b` | |

```bash
tools/ollama/setup.sh     # pulls both models and creates the -8k tag (idempotent)
```

**Why a `-8k` tag?** Recent Ollama versions pick the default context window from free VRAM, which is 256K
tokens on a 64 GB Mac. For a 4B model that is a ~42 GB KV cache, which pushes the machine into swap while the
image sidecar, Postgres and the browsers are running. The OpenAI-compatible `/v1` endpoint (used by AI SDK and
Pydantic AI) cannot pass `num_ctx` per request, so the cap is baked into a derived tag. It shares the
weights with `qwen3:4b-instruct` and needs no extra disk. Apps that use the native API (Spring AI, Eino) also
pass `num_ctx: 8192`, so every client shares one loaded runner instead of reloading the model.
