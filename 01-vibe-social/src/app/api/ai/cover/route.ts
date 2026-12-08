import { z } from "zod";
import { aiErrorResponse, AIUnavailableError, assertOllama } from "@/lib/ai/provider";
import { COVER_STYLES } from "@/lib/ai/schemas";
import { assertImagegen, COVER_SIZES, generateCover, ImageUnavailableError, toEnglishImagePrompt, type CoverRatio } from "@/lib/ai/images";
import { getSessionUserId } from "@/lib/session";

const input = z.object({
  title: z.string().max(80),
  body: z.string().max(3000),
  style: z.enum(COVER_STYLES.map((s) => s.key) as [string, ...string[]]),
  ratio: z.enum(["2:3", "1:1", "3:2"]).default("2:3"),
  /** English subject prompt from a previous call (variations reuse it, so only the seed changes). */
  subject: z.string().max(400).optional(),
  seed: z.number().int().min(0).max(2_000_000_000),
});

/** AI cover: (zh → en prompt via LLM) + style preset → local SDXL-Turbo → WebP in data/uploads. */
export async function POST(req: Request) {
  if (!(await getSessionUserId())) return Response.json({ error: "请先登录" }, { status: 401 });
  try {
    const { title, body, style, ratio, subject: given, seed } = input.parse(await req.json());
    await assertImagegen();
    let subject = given;
    if (!subject) {
      await assertOllama();
      subject = await toEnglishImagePrompt(title, body);
    }
    const preset = COVER_STYLES.find((s) => s.key === style)!;
    const prompt = `${subject}, ${preset.prompt}`;
    const url = await generateCover({ prompt, ratio: ratio as CoverRatio, seed });
    return Response.json({ url, subject, prompt, ratio: COVER_SIZES[ratio as CoverRatio].ratio });
  } catch (e) {
    if (e instanceof ImageUnavailableError) return Response.json({ error: e.message }, { status: 503 });
    if (e instanceof AIUnavailableError) return aiErrorResponse(e);
    return aiErrorResponse(e);
  }
}
