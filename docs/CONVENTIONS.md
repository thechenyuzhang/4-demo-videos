# Shared conventions for the four demo projects

Repo root: this repository (all paths below are relative to it).
Machine: Apple M2 Max (arm64), 64 GB RAM, macOS 26. No NVIDIA GPU (PyTorch uses `mps`).

| # | Folder | Product | Backend (language) | Frontend | AI framework |
|---|--------|---------|--------------------|----------|--------------|
| 1 | `01-vibe-social/` | **同频 Vibe** · AI 原生兴趣社交平台 | Next.js 16 Route Handlers + Server Actions (**TypeScript / Node**) + Drizzle ORM + SQLite | Next.js 16 / React 19 / Tailwind v4 / shadcn/ui / Motion | Vercel **AI SDK** + Ollama |
| 2 | `02-lumen-research/` | **求索 Lumen** · AI 科研助手智能体 (Research Agent) | **Java** Spring Boot 4 + **Spring AI** (tool calling, RAG) | Vue 3 + Vite + Pinia + Tailwind v4 | **Spring AI** + Ollama |
| 3 | `03-campus-bite/` | **食刻 CampusBite** · 云原生校园点餐平台 | **Go** 1.26 + PostgreSQL + Redis, Docker / K8s / Helm / GitHub Actions | Expo (React Native, iOS/Android/Web) student app + React/Vite merchant console | **Eino** (CloudWeGo) or raw Ollama tool-calling in Go |
| 4 | `04-medvision/` | **智影 MedVision** · AI 医学影像分析智能体 (Vision Agent) | **Python** FastAPI + **PyTorch** (MPS) | SvelteKit (Svelte 5) | **Pydantic AI** + Ollama |

## Ports (fixed — never use others; 5000/7000 are taken by macOS)

| Project | Service | Port |
|---|---|---|
| vibe | Next.js web+API | 4100 |
| lumen | Vue web (Vite) | 4200 |
| lumen | Spring Boot API | 4201 |
| campus | Expo web (student app) | 4300 |
| campus | Merchant console (Vite) | 4301 |
| campus | Go API | 4302 |
| campus | Postgres (docker) | 54330 |
| campus | Redis (docker) | 63790 |
| medvision | SvelteKit web | 4400 |
| medvision | FastAPI | 4401 |

## AI — local only, $0

**Never call a paid or cloud AI/API service** (no OpenAI/Anthropic/Gemini/Replicate keys, no cloud deploys). Everything runs on the local Ollama server. Make the base URL / model names configurable via env vars, with these defaults:

- Ollama: `http://localhost:11434` (already running; OpenAI-compatible endpoint at `/v1`, native at `/api`).
- Chat + tool calling: `qwen3:4b-instruct-8k` = `qwen3:4b-instruct` with `num_ctx 8192`, created by `tools/ollama/setup.sh` (verified: native tool calls work, good Chinese). **Never call the bare `qwen3:4b-instruct` tag**: Ollama 0.40 defaults it to a 256K context (≈42 GB), and `/v1` cannot override `num_ctx`. Native-API clients also pass `num_ctx: 8192` so everyone shares one runner. ~50 tok/s. First call after idle may take ~20 s to load — warm it up in your dev script.
- Embeddings: `qwen3-embedding:0.6b` (1024-dim, multilingual). `POST /api/embed {"model","input":[...]}`.
- Image generation: `x/z-image-turbo` (Ollama experimental image generation, 12 GB). See "Image generation" below.
- Keep prompts short and outputs bounded (`num_predict` / max tokens) so demos stay snappy. Stream wherever text is shown to users.
- Handle Ollama being down gracefully (clear error toast, never a white screen).

### Image generation (Ollama `x/z-image-turbo`)
See the section appended at the bottom of this file once verified.

## Toolchain notes

- Node 22.13 (arm64), npm 11, bun 1.3, pnpm is OLD (7.x) — use **npm** (or bun) for JS projects.
- Python: use **uv** with the arm64 interpreter `~/.local/share/uv/python/cpython-3.12.9-macos-aarch64-none/bin/python3.12` (the default `python3`/uv pythons on this machine are x86_64 and cannot run modern PyTorch). E.g. `uv venv --python ~/.local/share/uv/python/cpython-3.12.9-macos-aarch64-none/bin/python3.12 .venv`.
- Go 1.26.2 (arm64). Docker 24 is running (many unrelated containers exist — never touch them; namespace yours with a compose project name).
- Java: only **JDK 17 (x86_64, Rosetta)** is available: (`/usr/libexec/java_home -v 17`). Spring Boot 4 / Spring AI support Java 17 — target 17. Use the Maven wrapper (`./mvnw`).
- Library versions move fast and are newer than your training data (Next 16.5, AI SDK 7, Expo 58, SvelteKit 3, Vite 8, Tailwind 4.3, Spring Boot 4, Spring AI 2, LangGraph 1.x, Pydantic AI 2.x). **Install the latest stable versions, then read the installed package's types/README/docs in `node_modules` / site-packages / Maven sources jars when an API is unfamiliar** — do not guess APIs from memory.

## Quality bar

- This is a showcase for a bootcamp ("项目展示"): it must look **fancy, polished and modern**, and every feature listed in your brief must **actually work end to end** (real DB writes, real AI calls, real realtime updates). No dead buttons, no lorem ipsum, no placeholder pages.
- UI copy in **简体中文** (English for brand names / technical terms where natural). Seed data must be rich, realistic, deterministic and in Chinese where it is user content.
- Each project's visual identity must be clearly distinct from the other three (see your brief). Invest in typography, spacing, motion, empty/loading states, skeletons, toasts, hover states.
- Clean, typed, idiomatic code with a sensible structure. Lint/type-check clean.
- Each project folder contains:
  - `README.md` (Chinese + English headings OK): pitch, feature list, architecture (Mermaid diagram), tech stack table, how to run, project structure, screenshots (`docs/screenshots/*.png` taken by you via Playwright).
  - `dev.sh` — one command that installs nothing, starts every service of the project (backgrounded, logs to `.logs/`), waits until healthy, and prints URLs. `dev.sh stop` stops them. `setup.sh` (or Makefile target) for first-time install + seed.
  - Deterministic seed/reset so the demo can be recorded repeatedly from a clean state (`reset` endpoint or script).
- Do **not** run any git commands that change state (no add/commit/stash/checkout/push). The coordinator commits.
- Do **not** use the Claude Browser pane or Chrome tools (other agents share them). Verify UI with **headless Playwright** scripts (screenshots you then look at with the Read tool).
- Stay inside your own project folder (plus reading `docs/` and `tools/`). Do not modify other projects.

## Demo recording contract

The coordinator will record the final demo videos with the shared recorder in `tools/demo-recorder/` (Playwright + CDP screencast → 1080p MP4, with an animated fake cursor, chapter captions and title cards). Your job:

1. Add stable `data-demo="..."` attributes to every element the demo needs to click/type/assert.
2. Write `demo/demo.mjs` in your project that walks through **every feature** in a logical story (~3–5 minutes of video), using the recorder API documented in `tools/demo-recorder/README.md` (it will exist by the time you finish the app; if it does not yet, write the app first).
3. Run it once end to end to prove it works (it writes `videos/<name>.mp4`; that's fine — the coordinator re-records at the end).

## Image generation — local sidecar (verified contract)

Ollama's image models are not supported by the installed Ollama build, so image generation is served by a small shared **local** sidecar in `tools/imagegen/` (Python + diffusers **SDXL-Turbo** on Apple `mps`). It is infrastructure (like Ollama), not part of any project's backend. It speaks the **OpenAI Images API** shape so app code stays provider-agnostic:

- Start: `tools/imagegen/run.sh` (idempotent; backgrounds itself; logs to `tools/imagegen/.logs/`). Health: `GET http://localhost:4500/health` → `{"ok":true,"model":...}`.
- `POST http://localhost:4500/v1/images/generations` JSON `{"prompt": str, "size": "512x512"|"768x512"|"512x768"|"768x768", "n": 1, "response_format": "b64_json", "seed": int?, "steps": 1-4?, "negative_prompt": str?}` → `{"created": int, "data": [{"b64_json": "<png base64>"}]}`.
- ~2–5 s per 512² image; requests are serialized. Prompts must be **English** (translate Chinese prompts with the LLM first). Add style words ("food photography, soft light, 35mm", etc.).
- In app code, make the base URL configurable (`IMAGE_API_BASE_URL`, default `http://localhost:4500/v1`). With the AI SDK you can use an OpenAI-compatible image model pointed at it, or plain fetch.
- If `tools/imagegen/README.md` does not exist yet when you need it, the coordinator is still setting it up — build other parts first and check back.
