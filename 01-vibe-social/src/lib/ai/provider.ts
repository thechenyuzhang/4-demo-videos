import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

/** All AI runs locally on Ollama (OpenAI-compatible endpoint). No cloud keys, $0. */
export const AI_CONFIG = {
  ollamaBaseUrl: (process.env.OLLAMA_BASE_URL ?? "http://localhost:11434").replace(/\/$/, ""),
  chatModel: process.env.CHAT_MODEL ?? "qwen3:4b-instruct-8k",
  embedModel: process.env.EMBED_MODEL ?? "qwen3-embedding:0.6b",
  imageBaseUrl: (process.env.IMAGE_API_BASE_URL ?? "http://localhost:4500/v1").replace(/\/$/, ""),
  imageModel: process.env.IMAGE_MODEL ?? "sdxl-turbo",
};

// Silence the "responseFormat schema not supported" warning: we deliberately use JSON mode
// (Ollama's grammar-constrained json_schema mode re-orders keys alphabetically, which breaks
// progressive rendering), and validate the result with Zod on our side.
(globalThis as { AI_SDK_LOG_WARNINGS?: boolean }).AI_SDK_LOG_WARNINGS = false;

export const ollama = createOpenAICompatible({
  name: "ollama",
  baseURL: `${AI_CONFIG.ollamaBaseUrl}/v1`,
  supportsStructuredOutputs: false,
});

export const chatModel = ollama.chatModel(AI_CONFIG.chatModel);
export const embeddingModel = ollama.embeddingModel(AI_CONFIG.embedModel);

export class AIUnavailableError extends Error {
  constructor(message = "本地 AI 服务（Ollama）未启动，请先运行 ollama serve") {
    super(message);
    this.name = "AIUnavailableError";
  }
}

let lastOk = 0;
/** Cheap liveness probe (cached for 10 s) so routes can fail fast with a friendly message. */
export async function assertOllama(): Promise<void> {
  if (Date.now() - lastOk < 10_000) return;
  try {
    const res = await fetch(`${AI_CONFIG.ollamaBaseUrl}/api/tags`, { signal: AbortSignal.timeout(1500) });
    if (!res.ok) throw new Error(String(res.status));
    lastOk = Date.now();
  } catch {
    throw new AIUnavailableError();
  }
}

export function aiErrorResponse(err: unknown): Response {
  const unavailable = err instanceof AIUnavailableError;
  const message = unavailable ? err.message : "AI 生成失败，请稍后再试";
  if (!unavailable) console.error("[ai]", err);
  return Response.json({ error: message }, { status: unavailable ? 503 : 500 });
}
