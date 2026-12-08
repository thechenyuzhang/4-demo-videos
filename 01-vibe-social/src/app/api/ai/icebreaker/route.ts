import { streamText } from "ai";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { aiErrorResponse, assertOllama, chatModel } from "@/lib/ai/provider";
import { getCurrentUser } from "@/lib/session";

const input = z.object({ prompt: z.string() }); // target user id (useCompletion sends it as `prompt`)

/** 找搭子: a personalised icebreaker from the viewer to a matched person, grounded in shared interests. */
export async function POST(req: Request) {
  const me = await getCurrentUser();
  if (!me) return Response.json({ error: "请先登录" }, { status: 401 });
  try {
    const { prompt: targetId } = input.parse(await req.json());
    const other = db.select().from(schema.users).where(eq(schema.users.id, targetId)).get();
    if (!other) return Response.json({ error: "用户不存在" }, { status: 404 });
    const recent = db
      .select({ title: schema.posts.title })
      .from(schema.posts)
      .where(eq(schema.posts.authorId, other.id))
      .orderBy(desc(schema.posts.createdAt))
      .limit(3)
      .all()
      .map((p) => p.title);
    const shared = other.interests.filter((i) => me.interests.includes(i));
    await assertOllama();
    const result = streamText({
      model: chatModel,
      instructions:
        "你帮用户给兴趣相投的人写第一条私信（破冰）。要求：40-70 字，第一人称，自然真诚不油腻，提到对方的一个具体内容（最近的笔记或兴趣），最后抛出一个容易回答的问题或轻松的邀约。可带 1 个 emoji。直接输出私信内容。",
      prompt: `我：${me.name}，兴趣 ${me.interests.join("、")}，简介：${me.bio || "暂无"}\n对方：${other.name}（${other.city}），兴趣 ${other.interests.join("、")}，简介：${other.bio}\n共同兴趣：${shared.join("、") || "无明显重合，从对方兴趣切入"}\n对方最近的笔记：${recent.join("；") || "暂无"}`,
      maxOutputTokens: 160,
      temperature: 0.9,
    });
    return result.toTextStreamResponse();
  } catch (e) {
    return aiErrorResponse(e);
  }
}
