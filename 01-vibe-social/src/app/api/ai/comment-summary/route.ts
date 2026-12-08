import { streamText } from "ai";
import { z } from "zod";
import { aiErrorResponse, assertOllama, chatModel } from "@/lib/ai/provider";
import { getComments, getPostDetail } from "@/lib/queries";
import { getSessionUserId } from "@/lib/session";

const input = z.object({ postId: z.string() });

/** AI 评论区总结: a 3-line digest of what the comment section is talking about. */
export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return Response.json({ error: "请先登录" }, { status: 401 });
  try {
    const { postId } = input.parse(await req.json());
    const post = getPostDetail(postId, userId);
    if (!post) return Response.json({ error: "笔记不存在" }, { status: 404 });
    const flat = getComments(postId).flatMap((c) => [c, ...c.replies]);
    if (flat.length < 2) return new Response("💬 评论还不多，快来抢沙发吧～", { headers: { "content-type": "text/plain; charset=utf-8" } });
    await assertOllama();
    const result = streamText({
      model: chatModel,
      instructions:
        "你是社区评论区总结助手。阅读笔记和评论，用 3 行总结大家在聊什么：每行以一个贴切的 emoji 开头，20-35 字，涵盖主要观点、高频问题和作者的回答。不要编造评论里没有的信息，不要使用 Markdown。",
      prompt: `笔记标题：${post.title}\n笔记正文：${post.body.slice(0, 300)}\n\n评论（${flat.length} 条）：\n${flat
        .slice(0, 30)
        .map((c) => `- ${c.author.name}：${c.body}`)
        .join("\n")}`,
      maxOutputTokens: 220,
      temperature: 0.5,
    });
    return result.toTextStreamResponse();
  } catch (e) {
    return aiErrorResponse(e);
  }
}
