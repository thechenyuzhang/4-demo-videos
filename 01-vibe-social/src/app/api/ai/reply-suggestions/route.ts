import { Output, streamText } from "ai";
import { z } from "zod";
import { aiErrorResponse, assertOllama, chatModel } from "@/lib/ai/provider";
import { suggestionsSchema } from "@/lib/ai/schemas";
import { getComments, getPostDetail } from "@/lib/queries";
import { getCurrentUser } from "@/lib/session";

const input = z.object({ postId: z.string(), replyTo: z.string().optional() });

/** AI 回复建议: three short, differently-toned comment suggestions for the viewer. */
export async function POST(req: Request) {
  const me = await getCurrentUser();
  if (!me) return Response.json({ error: "请先登录" }, { status: 401 });
  try {
    const { postId, replyTo } = input.parse(await req.json());
    const post = getPostDetail(postId, me.id);
    if (!post) return Response.json({ error: "笔记不存在" }, { status: 404 });
    const all = getComments(postId).flatMap((c) => [c, ...c.replies]);
    const target = replyTo ? all.find((c) => c.id === replyTo) : null;
    await assertOllama();
    const result = streamText({
      model: chatModel,
      instructions:
        "你帮用户在兴趣社区写评论。给出 3 条风格不同的简短回复（一条真诚共鸣、一条具体提问、一条俏皮有梗），每条 25 字以内，口语化，可带 1 个 emoji，要和内容具体相关。" +
        '只输出 JSON：{"suggestions": ["...", "...", "..."]}',
      prompt: `我的兴趣：${me.interests.join("、")}\n笔记作者：${post.author.name}\n标题：${post.title}\n正文：${post.body.slice(0, 300)}\n${
        target ? `我要回复 ${target.author.name} 的评论：「${target.body}」` : `已有评论：${all.slice(0, 5).map((c) => c.body).join(" / ") || "暂无"}`
      }`,
      output: Output.object({ schema: suggestionsSchema }),
      maxOutputTokens: 200,
      temperature: 0.95,
    });
    return result.toTextStreamResponse();
  } catch (e) {
    return aiErrorResponse(e);
  }
}
