import { sql } from "drizzle-orm";
import { db } from "@/db";
import { AI_CONFIG } from "@/lib/ai/provider";

export const dynamic = "force-dynamic";

async function probe(url: string) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(1500) });
    return r.ok;
  } catch {
    return false;
  }
}

export async function GET() {
  const dbOk = db.get<{ n: number }>(sql`select count(*) as n from posts`)?.n ?? 0;
  const [ollama, imagegen] = await Promise.all([
    probe(`${AI_CONFIG.ollamaBaseUrl}/api/tags`),
    probe(`${AI_CONFIG.imageBaseUrl.replace(/\/v1$/, "")}/health`),
  ]);
  return Response.json({ ok: true, posts: dbOk, ollama, imagegen, models: { chat: AI_CONFIG.chatModel, embed: AI_CONFIG.embedModel } });
}
