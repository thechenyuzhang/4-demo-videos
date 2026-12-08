import { z } from "zod";
import { getPostCards } from "@/lib/queries";
import { rankFollowing, rankForYou, rankHot } from "@/lib/recommender";
import { getSessionUserId } from "@/lib/session";

const input = z.object({
  tab: z.enum(["foryou", "following", "hot"]),
  exclude: z.array(z.string()).max(500).default([]),
  limit: z.number().int().min(1).max(30).default(12),
});

/** Feed pages. The client sends the ids it already shows, so re-ranking never duplicates cards. */
export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return Response.json({ error: "请先登录" }, { status: 401 });
  const { tab, exclude, limit } = input.parse(await req.json());
  const t0 = performance.now();
  const ranked =
    tab === "foryou" ? rankForYou(userId, { exclude, limit }) : tab === "hot" ? rankHot({ exclude, limit }) : rankFollowing(userId, { exclude, limit });
  const items = getPostCards(
    ranked.map((r) => r.id),
    userId,
    new Map(ranked.map((r) => [r.id, r.why])),
  );
  return Response.json({ items, hasMore: ranked.length === limit, tookMs: Math.round(performance.now() - t0) });
}
