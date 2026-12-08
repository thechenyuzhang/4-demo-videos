import { db } from "@/db";
import { seedDatabase } from "@/db/seed/run";
import { clearVectorCache } from "@/lib/recommender";

/** Restore the deterministic demo state (used by the demo recorder before each take). Local only. */
export async function POST(req: Request) {
  const host = new URL(req.url).hostname;
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)) return new Response("forbidden", { status: 403 });
  const t0 = Date.now();
  await seedDatabase(db);
  clearVectorCache();
  return Response.json({ ok: true, ms: Date.now() - t0 });
}
