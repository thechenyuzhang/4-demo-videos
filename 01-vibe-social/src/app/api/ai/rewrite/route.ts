import { streamText } from "ai";
import { z } from "zod";
import { aiErrorResponse, assertOllama, chatModel } from "@/lib/ai/provider";
import { TONES } from "@/lib/ai/schemas";
import { getSessionUserId } from "@/lib/session";

const input = z.object({
  prompt: z.string().max(3000), // body text (useCompletion sends it as `prompt`)
  mode: z.enum(["polish", "continue"]),
  title: z.string().max(80).optional(),
  tone: z.string().optional(),
});

/** "AI 润色" (rewrite the body) and "续写" (continue the body) — plain streamed text. */
export async function POST(req: Request) {
  if (!(await getSessionUserId())) return Response.json({ error: "请先登录" }, { status: 401 });
  try {
    const { prompt: body, mode, title, tone } = input.parse(await req.json());
    const t = TONES.find((x) => x.key === tone) ?? TONES[0];
    await assertOllama();
    const result = streamText({
      model: chatModel,
      instructions:
        mode === "polish"
          ? `你是资深内容编辑。润色用户的笔记正文：保持原意和所有具体信息，让表达更生动、节奏更好、更有感染力。风格：${t.hint}。直接输出润色后的正文（不要标题、不要解释），150-240 字，用换行分段。`
          : `你是笔记续写助手。顺着用户正文的语气和内容自然往下写 2-3 段（60-120 字），补充实用细节或感受，可以收尾。只输出新增的续写内容，不要重复原文。`,
      prompt: `${title ? `标题：${title}\n` : ""}正文：\n${body}`,
      maxOutputTokens: mode === "polish" ? 600 : 300,
      temperature: 0.8,
    });
    return result.toTextStreamResponse();
  } catch (e) {
    return aiErrorResponse(e);
  }
}
