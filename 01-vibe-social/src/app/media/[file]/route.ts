import fs from "node:fs/promises";
import path from "node:path";
import { UPLOAD_DIR } from "@/lib/ai/images";

/** Serves AI-generated images written at runtime (public/ is frozen at build time in `next start`). */
export async function GET(_req: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  if (!/^[a-f0-9]{16}\.webp$/.test(file)) return new Response("not found", { status: 404 });
  try {
    const data = await fs.readFile(path.join(UPLOAD_DIR, file));
    return new Response(new Uint8Array(data), {
      headers: { "content-type": "image/webp", "cache-control": "public, max-age=31536000, immutable" },
    });
  } catch {
    return new Response("not found", { status: 404 });
  }
}
