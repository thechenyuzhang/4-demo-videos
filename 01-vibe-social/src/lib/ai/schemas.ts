import { z } from "zod";

/** Zod schemas shared by the AI route handlers (server) and useObject hooks (client). */

export const personaSchema = z.object({
  nickname: z.string().describe("昵称建议，2-6 个字，可爱好记"),
  title: z.string().describe("人格称号，6-10 个字，如“城市光影捕手”"),
  bio: z.string().describe("一句话个人简介，第一人称，40 字以内"),
  keywords: z.array(z.string()).describe("3-4 个 vibe 关键词，每个 2-4 字"),
  emoji: z.string().describe("代表你的 1-2 个 emoji"),
});
export type Persona = z.infer<typeof personaSchema>;

export const draftSchema = z.object({
  title: z.string().describe("标题，20 字以内，可带 1 个 emoji"),
  body: z.string().describe("正文，150-220 字，分 3-5 段，用 \\n 分段"),
  hashtags: z.array(z.string()).describe("3-5 个话题标签，不带 #"),
});
export type Draft = z.infer<typeof draftSchema>;

export const suggestionsSchema = z.object({
  suggestions: z.array(z.string()).describe("3 条简短回复建议，每条 25 字以内，风格各不相同"),
});

export const TONES = [
  { key: "xhs", label: "小红书风", emoji: "📕", hint: "小红书爆款笔记风格：口语化、真诚、有干货，适度使用 emoji 和分段，开头抓人" },
  { key: "literary", label: "文艺", emoji: "🌙", hint: "文艺清新风格：细腻、有画面感和情绪，句子有节奏，少用 emoji" },
  { key: "funny", label: "幽默", emoji: "🤪", hint: "幽默搞笑风格：自嘲、夸张、有梗，像和朋友吐槽，读起来想笑" },
  { key: "guide", label: "干货", emoji: "📌", hint: "干货攻略风格：信息密度高、条理清晰，用 1️⃣2️⃣3️⃣ 分点，给出具体数字和建议" },
] as const;
export type ToneKey = (typeof TONES)[number]["key"];

export const COVER_STYLES = [
  { key: "film", label: "胶片摄影", emoji: "🎞️", prompt: "analog film photography, kodak portra 400, soft natural light, 35mm, grain, warm tones" },
  { key: "illustration", label: "插画", emoji: "🖍️", prompt: "flat vector illustration, cute, pastel colors, clean shapes, editorial illustration" },
  { key: "3d", label: "3D", emoji: "🧊", prompt: "3d render, cute clay style, soft studio lighting, vibrant pastel colors, octane render" },
  { key: "watercolor", label: "水彩", emoji: "🎨", prompt: "watercolor painting, soft washes, paper texture, delicate, dreamy" },
  { key: "cyberpunk", label: "赛博朋克", emoji: "🌆", prompt: "cyberpunk style, neon pink and violet lights, night, rain reflections, cinematic, futuristic" },
] as const;
export type CoverStyleKey = (typeof COVER_STYLES)[number]["key"];
