import { Output, streamText } from "ai";
import { z } from "zod";
import { aiErrorResponse, assertOllama, chatModel } from "@/lib/ai/provider";
import { suggestionsSchema } from "@/lib/ai/schemas";
import { getConversation } from "@/lib/queries";
import { getCurrentUser } from "@/lib/session";

const input = z.object({ conversationId: z.string() });

/** 私信 AI 回复建议: three quick replies based on the latest messages. */
export async function POST(req: Request) {
  const me = await getCurrentUser();
  if (!me) return Response.json({ error: "请先登录" }, { status: 401 });
  try {
    const { conversationId } = input.parse(await req.json());
    const conv = getConversation(conversationId, me.id);
    if (!conv) return Response.json({ error: "会话不存在" }, { status: 404 });
    const history = conv.messages
      .slice(-8)
      .map((m) => `${m.senderId === me.id ? "我" : conv.other.name}：${m.body}`)
      .join("\n");
    await assertOllama();
    const result = streamText({
      model: chatModel,
      instructions:
        "你是私信回复助手。根据聊天记录，帮“我”想 3 条接下来可以发的回复：风格分别是热情回应、具体追问/约定细节、轻松幽默。每条 30 字以内，口语化，可带 1 个 emoji。" +
        '只输出 JSON：{"suggestions": ["...", "...", "..."]}',
      prompt: `我：${me.name}（兴趣 ${me.interests.join("、")}）\n对方：${conv.other.name}（兴趣 ${conv.other.interests.join("、")}）\n聊天记录：\n${history || "（还没有消息，这是第一句）"}`,
      output: Output.object({ schema: suggestionsSchema }),
      maxOutputTokens: 220,
      temperature: 0.9,
    });
    return result.toTextStreamResponse();
  } catch (e) {
    return aiErrorResponse(e);
  }
}
