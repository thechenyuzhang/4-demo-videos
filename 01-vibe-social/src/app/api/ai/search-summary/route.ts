import { streamText } from "ai";
import { z } from "zod";
import { aiErrorResponse, assertOllama, chatModel } from "@/lib/ai/provider";
import { semanticSearch } from "@/lib/search";
import { getSessionUserId } from "@/lib/session";
import { db, schema } from "@/db";
import { inArray } from "drizzle-orm";

const input = z.object({ prompt: z.string().trim().min(1).max(100) });

/** AI 搜索解读: a two-sentence answer grounded in the top semantic matches (RAG-style). */
export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return Response.json({ error: "请先登录" }, { status: 401 });
  try {
    const { prompt: q } = input.parse(await req.json());
    await assertOllama();
    const res = await semanticSearch(q, userId);
    const top = res.posts.slice(0, 5);
    const bodies = new Map(
      db.select({ id: schema.posts.id, body: schema.posts.body }).from(schema.posts).where(inArray(schema.posts.id, top.map((p) => p.id))).all().map((r) => [r.id, r.body]),
    );
    const result = streamText({
      model: chatModel,
      instructions:
        "你是兴趣社区的搜索助手。根据检索到的笔记回答用户的需求：先用一句话点出最匹配的 1-2 个去处/方案（带出处作者名），再用一句话给个实用建议。总共 60-90 字，只基于给出的笔记内容，不要编造，不要用 Markdown。",
      prompt: `用户搜索：${q}\n\n检索结果：\n${top.map((p, i) => `${i + 1}. 「${p.title}」by ${p.author.name}：${(bodies.get(p.id) ?? "").slice(0, 160)}`).join("\n")}`,
      maxOutputTokens: 200,
      temperature: 0.5,
    });
    return result.toTextStreamResponse();
  } catch (e) {
    return aiErrorResponse(e);
  }
}
