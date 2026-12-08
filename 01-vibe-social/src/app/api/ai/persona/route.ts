import { Output, streamText } from "ai";
import { z } from "zod";
import { aiErrorResponse, assertOllama, chatModel } from "@/lib/ai/provider";
import { personaSchema } from "@/lib/ai/schemas";
import { getSessionUserId } from "@/lib/session";

const input = z.object({ interests: z.array(z.string()).min(1).max(12), name: z.string().max(24).optional() });

/** 兴趣 DNA: streams a structured persona card (JSON) generated from the chosen interests. */
export async function POST(req: Request) {
  if (!(await getSessionUserId())) return Response.json({ error: "请先登录" }, { status: 401 });
  try {
    const { interests, name } = input.parse(await req.json());
    await assertOllama();
    const result = streamText({
      model: chatModel,
      instructions:
        "你是「同频 Vibe」的兴趣 DNA 分析师，擅长从兴趣组合中读出一个人的气质。只输出 JSON，字段顺序严格为：" +
        '{"nickname": 昵称建议(2-6字), "title": 人格称号(6-10字), "bio": 第一人称一句话简介(40字以内，具体、有画面感), "keywords": [3-4个vibe关键词，每个2-4字], "emoji": 1-2个emoji}。' +
        "风格年轻、俏皮、真诚，不要套话。",
      prompt: `用户当前昵称：${name ?? "新朋友"}\n兴趣：${interests.join("、")}\n请生成兴趣 DNA 人格卡。`,
      output: Output.object({ schema: personaSchema }),
      maxOutputTokens: 260,
      temperature: 0.9,
    });
    return result.toTextStreamResponse();
  } catch (e) {
    return aiErrorResponse(e);
  }
}
