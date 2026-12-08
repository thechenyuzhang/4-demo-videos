import "server-only";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { generateImage, generateText } from "ai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { AI_CONFIG, chatModel } from "./provider";

/** Local image sidecar (SDXL-Turbo) speaking the OpenAI Images API. */
const imagegen = createOpenAICompatible({ name: "imagegen", baseURL: AI_CONFIG.imageBaseUrl });
const imageModel = imagegen.imageModel(AI_CONFIG.imageModel);

export const UPLOAD_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR ?? "data/uploads");

export const COVER_SIZES = {
  "2:3": { size: "512x768", ratio: 512 / 768 },
  "1:1": { size: "512x512", ratio: 1 },
  "3:2": { size: "768x512", ratio: 768 / 512 },
} as const;
export type CoverRatio = keyof typeof COVER_SIZES;

export class ImageUnavailableError extends Error {
  constructor() {
    super("本地图像生成服务未启动（tools/imagegen/run.sh）");
  }
}

/** Fail fast only when the sidecar is unreachable; a slow health probe just means it is busy (requests are serialized). */
export async function assertImagegen() {
  try {
    const res = await fetch(`${AI_CONFIG.imageBaseUrl.replace(/\/v1$/, "")}/health`, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) throw new ImageUnavailableError();
  } catch (e) {
    if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) return;
    throw new ImageUnavailableError();
  }
}

/** Chinese post → concise English diffusion prompt (the image model only understands English). */
export async function toEnglishImagePrompt(title: string, body: string): Promise<string> {
  const { text } = await generateText({
    model: chatModel,
    instructions:
      "You write prompts for a text-to-image model. Read the Chinese social-media post and output ONE concise English image prompt " +
      "(15-35 words): the main subject, setting, mood, lighting and composition. Describe a scene, not text. " +
      "No quotes, no people's faces in close-up, no words/letters/logos in the image. Output only the prompt.",
    prompt: `标题：${title}\n正文：${body.slice(0, 400)}`,
    maxOutputTokens: 90,
    temperature: 0.6,
  });
  return text.replace(/^["'“]|["'”]$/g, "").replace(/\s+/g, " ").trim();
}

export async function generateCover(opts: { prompt: string; ratio: CoverRatio; seed: number }) {
  const { size } = COVER_SIZES[opts.ratio];
  const { image } = await generateImage({
    model: imageModel,
    prompt: opts.prompt,
    size: size as `${number}x${number}`,
    n: 1,
    providerOptions: {
      imagegen: {
        seed: opts.seed,
        steps: 4,
        response_format: "b64_json",
        negative_prompt: "text, letters, words, watermark, logo, signature, low quality, blurry, deformed",
      },
    },
    maxRetries: 0,
  });
  return saveImage(Buffer.from(image.uint8Array));
}

export async function saveImage(png: Buffer, resize?: number) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  let img = sharp(png);
  if (resize) img = img.resize(resize, resize);
  const webp = await img.webp({ quality: 80 }).toBuffer();
  const name = `${crypto.randomBytes(8).toString("hex")}.webp`;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), webp);
  return `/media/${name}`;
}

/** AI avatar in the same 3D-cartoon style as the seeded personas. */
export async function generateAvatar(description: string, seed: number) {
  const { image } = await generateImage({
    model: imageModel,
    prompt: `3d cartoon avatar portrait of ${description}, pastel gradient background, soft lighting, pixar style, high quality`,
    size: "512x512",
    n: 1,
    providerOptions: { imagegen: { seed, steps: 4, response_format: "b64_json", negative_prompt: "text, watermark, blurry, deformed" } },
    maxRetries: 0,
  });
  return saveImage(Buffer.from(image.uint8Array), 256);
}
