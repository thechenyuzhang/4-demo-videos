/**
 * One-off generator for the committed seed artwork (avatars, circle covers, post covers).
 * Calls the local image sidecar (OpenAI Images API shape, SDXL-Turbo) and writes optimised WebP
 * files to public/seed/. Existing files are skipped, so `npm run db:seed` never needs this.
 *
 *   npm run seed:images            # generate missing images
 *   npm run seed:images -- --force # regenerate everything
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import sharp from "sharp";
import { SEED_USERS } from "../src/db/seed/users";
import { SEED_CIRCLES } from "../src/db/seed/circles";
import { SEED_POSTS } from "../src/db/seed/posts";

const BASE = (process.env.IMAGE_API_BASE_URL ?? "http://localhost:4500/v1").replace(/\/$/, "");
const OUT = path.resolve("public/seed");
const FORCE = process.argv.includes("--force");
const NEGATIVE = "text, letters, words, watermark, logo, signature, low quality, blurry, deformed, ugly, extra fingers";
const MAX_BYTES = 80 * 1024;

type Job = { file: string; prompt: string; size: string; resize?: [number, number]; seedKey: string };

const SIZE = { "2:3": "512x768", "1:1": "512x512", "3:2": "768x512" } as const;

const jobs: Job[] = [
  ...SEED_USERS.map((u) => ({ file: `avatars/${u.id}.webp`, prompt: u.avatarPrompt, size: "512x512", resize: [256, 256] as [number, number], seedKey: u.id })),
  ...SEED_CIRCLES.map((c) => ({ file: `circles/${c.slug}.webp`, prompt: `${c.coverPrompt}, high quality`, size: "768x512", seedKey: c.slug })),
  ...SEED_POSTS.map((p) => ({ file: `posts/${p.id}.webp`, prompt: `${p.coverPrompt}, high quality, aesthetic`, size: SIZE[p.aspect], seedKey: p.id })),
  // starter avatars offered on the sign-up screen
  ...[
    "a young woman with pink curly hair and star earrings",
    "a young man with round glasses and a yellow hoodie",
    "a young woman with a black bob haircut and a beret",
    "a young man with dyed blue hair and headphones",
    "a young woman with long braids and a denim jacket",
    "a young man with a buzz cut and a striped shirt",
  ].map((d, i) => ({ file: `starters/a${i + 1}.webp`, prompt: `3d cartoon avatar portrait of ${d}, friendly smile, pastel gradient background, soft lighting, pixar style`, size: "512x512", resize: [256, 256] as [number, number], seedKey: `starter${i}` })),
];

function seedOf(key: string) {
  return crypto.createHash("md5").update(key).digest().readUInt32LE(0) % 2_000_000_000;
}

async function toWebp(png: Buffer, resize?: [number, number]) {
  for (const quality of [78, 70, 62, 55, 48]) {
    let img = sharp(png);
    if (resize) img = img.resize(resize[0], resize[1]);
    const out = await img.webp({ quality, effort: 5 }).toBuffer();
    if (out.byteLength <= MAX_BYTES) return out;
  }
  return sharp(png).resize(resize?.[0], resize?.[1]).webp({ quality: 40 }).toBuffer();
}

/** The sidecar serialises requests (other apps may be queued), so retry on timeouts. */
async function generate(job: Job, attempt = 1): Promise<{ data: { b64_json: string }[] }> {
  try {
    const res = await fetch(`${BASE}/images/generations`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ prompt: job.prompt, size: job.size, n: 1, response_format: "b64_json", seed: seedOf(job.seedKey), steps: 4, negative_prompt: NEGATIVE }),
    });
    if (!res.ok) throw new Error(`imagegen ${res.status}: ${await res.text()}`);
    return (await res.json()) as { data: { b64_json: string }[] };
  } catch (err) {
    if (attempt >= 6) throw err;
    console.warn(`  retry ${job.file} (${(err as Error).message})`);
    await new Promise((r) => setTimeout(r, 3000 * attempt));
    return generate(job, attempt + 1);
  }
}

let done = 0;
for (const job of jobs) {
  const dest = path.join(OUT, job.file);
  if (!FORCE && fs.existsSync(dest)) continue;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const t0 = Date.now();
  const json = await generate(job);
  const webp = await toWebp(Buffer.from(json.data[0].b64_json, "base64"), job.resize);
  fs.writeFileSync(dest, webp);
  done++;
  console.log(`✓ ${job.file} ${(webp.byteLength / 1024).toFixed(0)} KB ${Date.now() - t0} ms`);
}
console.log(`generated ${done} images (${jobs.length} total)`);
