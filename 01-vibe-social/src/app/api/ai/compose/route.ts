import { Output, streamText } from "ai";
import { z } from "zod";
import { aiErrorResponse, assertOllama, chatModel } from "@/lib/ai/provider";
import { draftSchema, TONES } from "@/lib/ai/schemas";
import { getSessionUserId } from "@/lib/session";

const input = z.object({ idea: z.string().trim().min(2).max(800), tone: z.enum(TONES.map((t) => t.key) as [string, ...string[]]) });

/** AI 创作工坊: rough idea → polished post (title / body / hashtags) as a streamed structured object. */
export async function POST(req: Request) {
  if (!(await getSessionUserId())) return Response.json({ error: "请先登录" }, { status: 401 });
  try {
    const { idea, tone } = input.parse(await req.json());
    const t = TONES.find((x) => x.key === tone)!;
    await assertOllama();
    const result = streamText({
      model: chatModel,
      instructions:
        `你是兴趣社区「同频 Vibe」的笔记创作助手。把用户零散的想法写成一篇高质量笔记。风格：${t.hint}。` +
        '只输出 JSON，字段顺序严格为：{"title": 标题(20字以内，可带1个emoji), "body": 正文(150-220字，3-5段，用\\n分段，保留用户提到的具体细节，不要编造价格等事实), "hashtags": [3-5个话题，不带#]}。',
      prompt: `我的想法/笔记：\n${idea}`,
      output: Output.object({ schema: draftSchema }),
      maxOutputTokens: 700,
      temperature: 0.85,
    });
    return result.toTextStreamResponse();
  } catch (e) {
    return aiErrorResponse(e);
  }
}
