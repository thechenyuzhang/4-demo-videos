import "server-only";
import { desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { blend, cosine, fromBuffer, toBuffer, type Vec } from "@/lib/vectors";
import { emojiFor } from "@/lib/interests";

/**
 * Hybrid "For You" recommender
 * ────────────────────────────
 *   relevance = 0.56·sim  + 0.14·engagement + 0.16·recency + 0.08·following + 0.06·circle
 *     sim         cosine(user taste vector, post embedding), min-max scaled over the candidate pool
 *     engagement  log1p(likes + 2·saves + 3·comments), scaled to [0,1]
 *     recency     exp(−age / 72h)
 *   then Maximal Marginal Relevance re-ranking for diversity:
 *     pick argmax  λ·relevance − (1−λ)·max cos(post, already picked)      (λ = 0.72)
 * The taste vector = profile embedding blended with liked/saved posts (recomputed on every like/save).
 */

import type { Why } from "@/lib/recommender-types";
export type { Why, WhyKind } from "@/lib/recommender-types";

export interface Ranked {
  id: string;
  score: number;
  why: Why;
}

const W = { sim: 0.56, eng: 0.14, rec: 0.16, follow: 0.08, circle: 0.06 };
const LAMBDA = 0.72;
const SIMILAR_TO_LIKED = 0.45;
const HOUR = 3_600_000;

const g = globalThis as unknown as { __vibeVecCache?: Map<string, Vec> };
const vecCache = g.__vibeVecCache ?? (g.__vibeVecCache = new Map());

export function clearVectorCache() {
  vecCache.clear();
}

function postVec(id: string, blob: Buffer | null): Vec | null {
  const hit = vecCache.get(id);
  if (hit) return hit;
  const v = fromBuffer(blob);
  if (v) vecCache.set(id, v);
  return v;
}

type Candidate = {
  id: string;
  authorId: string;
  authorName: string;
  circleId: string | null;
  title: string;
  tags: string[];
  likeCount: number;
  saveCount: number;
  commentCount: number;
  createdAt: Date;
  vec: Vec | null;
};

function loadCandidates(): Candidate[] {
  const rows = db
    .select({
      id: schema.posts.id,
      authorId: schema.posts.authorId,
      authorName: schema.users.name,
      circleId: schema.posts.circleId,
      title: schema.posts.title,
      tags: schema.posts.tags,
      likeCount: schema.posts.likeCount,
      saveCount: schema.posts.saveCount,
      commentCount: schema.posts.commentCount,
      createdAt: schema.posts.createdAt,
      embedding: schema.posts.embedding,
    })
    .from(schema.posts)
    .innerJoin(schema.users, eq(schema.users.id, schema.posts.authorId))
    .all();
  return rows.map(({ embedding, ...r }) => ({ ...r, vec: postVec(r.id, embedding) }));
}

function viewerContext(userId: string) {
  const user = db.query.users.findFirst({ where: eq(schema.users.id, userId) }).sync();
  if (!user) throw new Error("user not found");
  const taste = fromBuffer(user.tasteEmbedding) ?? fromBuffer(user.profileEmbedding);
  const following = new Set(
    db.select({ id: schema.follows.followeeId }).from(schema.follows).where(eq(schema.follows.followerId, userId)).all().map((r) => r.id),
  );
  const circles = db
    .select({ id: schema.circleMembers.circleId, name: schema.circles.name, emoji: schema.circles.emoji })
    .from(schema.circleMembers)
    .innerJoin(schema.circles, eq(schema.circles.id, schema.circleMembers.circleId))
    .where(eq(schema.circleMembers.userId, userId))
    .all();
  const likedRows = db
    .select({ id: schema.likes.postId, at: schema.likes.createdAt })
    .from(schema.likes)
    .where(eq(schema.likes.userId, userId))
    .orderBy(desc(schema.likes.createdAt))
    .limit(30)
    .all();
  const liked = new Map(likedRows.map((r) => [r.id, r.at.getTime()]));
  return { user, taste, following, circles: new Map(circles.map((c) => [c.id, c])), liked, likedOrder: likedRows.map((r) => r.id) };
}

function engagement(c: Candidate) {
  return Math.log1p(c.likeCount + 2 * c.saveCount + 3 * c.commentCount);
}

export function rankForYou(userId: string, opts: { exclude?: Iterable<string>; limit?: number } = {}): Ranked[] {
  const limit = opts.limit ?? 12;
  const exclude = new Set(opts.exclude ?? []);
  const ctx = viewerContext(userId);
  const all = loadCandidates().filter((c) => c.authorId !== userId);
  const pool = all.filter((c) => !exclude.has(c.id));
  if (!pool.length) return [];

  const now = Date.now();
  const sims = new Map(pool.map((c) => [c.id, cosine(ctx.taste, c.vec)]));
  const simVals = [...sims.values()];
  const [sMin, sMax] = [Math.min(...simVals), Math.max(...simVals)];
  const maxEng = Math.max(...all.map(engagement), 1);

  const scored = pool.map((c) => {
    const sim = sims.get(c.id)!;
    const simN = sMax > sMin ? (sim - sMin) / (sMax - sMin) : 0.5;
    const eng = engagement(c) / maxEng;
    const rec = Math.exp(-(now - c.createdAt.getTime()) / (72 * HOUR));
    const fol = ctx.following.has(c.authorId) ? 1 : 0;
    const cir = c.circleId && ctx.circles.has(c.circleId) ? 1 : 0;
    // Already-liked posts sink (but are not removed): the feed should keep surfacing new things.
    // A post you liked moments ago sinks harder — you just saw it — and relaxes to 0.18 within ~an hour.
    const likedAt = ctx.liked.get(c.id);
    const seen = likedAt === undefined ? 0 : 0.18 + 0.32 * Math.exp(-(now - likedAt) / HOUR);
    const relevance = W.sim * simN + W.eng * eng + W.rec * rec + W.follow * fol + W.circle * cir - seen;
    return { c, sim, simN, eng, rec, fol, cir, relevance };
  });

  // MMR — diversity against items picked in this page (and the tail of what the client already shows)
  const picked: typeof scored = [];
  const recentShown = all.filter((c) => exclude.has(c.id)).slice(-6);
  const remaining = [...scored];
  while (picked.length < limit && remaining.length) {
    let best = 0;
    let bestVal = -Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const r = remaining[i];
      let maxSim = 0;
      for (const p of picked) maxSim = Math.max(maxSim, cosine(r.c.vec, p.c.vec));
      for (const p of recentShown) maxSim = Math.max(maxSim, cosine(r.c.vec, p.vec) * 0.8);
      const val = LAMBDA * r.relevance - (1 - LAMBDA) * maxSim;
      if (val > bestVal) {
        bestVal = val;
        best = i;
      }
    }
    picked.push(remaining.splice(best, 1)[0]);
  }

  const likedVecs = ctx.likedOrder
    .map((id) => all.find((c) => c.id === id))
    .filter((c): c is Candidate => !!c && !!c.vec);

  return picked.map((r) => ({ id: r.c.id, score: Number(r.relevance.toFixed(4)), why: explain(r, ctx, likedVecs) }));
}

function explain(
  r: { c: Candidate; sim: number; simN: number; eng: number; rec: number; fol: number; cir: number },
  ctx: ReturnType<typeof viewerContext>,
  liked: Candidate[],
): Why {
  const sim = Number(r.sim.toFixed(2));
  const interests = ctx.user.interests;
  const shared = r.c.tags.find((t) => interests.includes(t));
  // 1) the user's most similar liked post, when it is clearly the driver
  let bestLiked: Candidate | null = null;
  let bestLikedSim = 0;
  for (const l of liked) {
    if (l.id === r.c.id) continue;
    const s = cosine(l.vec, r.c.vec);
    if (s > bestLikedSim) {
      bestLikedSim = s;
      bestLiked = l;
    }
  }
  // qwen3-embedding post↔post cosines: median ≈ 0.24, p95 ≈ 0.44, so > 0.45 is a genuinely close neighbour.
  if (bestLiked && bestLikedSim > SIMILAR_TO_LIKED && liked.indexOf(bestLiked) < 5) {
    const t = bestLiked.title.length > 10 ? `${bestLiked.title.slice(0, 10)}…` : bestLiked.title;
    return { kind: "similar", label: `和你赞过的「${t}」相似 · ${bestLikedSim.toFixed(2)}`, similarity: Number(bestLikedSim.toFixed(2)) };
  }
  if (shared && r.simN > 0.35) return { kind: "interest", label: `因为你喜欢 #${shared} · 相似度 ${sim.toFixed(2)}`, similarity: sim };
  if (r.fol) return { kind: "following", label: `你关注的 ${r.c.authorName} 发布了新笔记`, similarity: sim };
  if (r.cir && r.c.circleId) {
    const c = ctx.circles.get(r.c.circleId)!;
    return { kind: "circle", label: `来自你加入的 ${c.emoji} ${c.name}`, similarity: sim };
  }
  if (r.rec > 0.85) return { kind: "fresh", label: `刚刚发布 · 相似度 ${sim.toFixed(2)}`, similarity: sim };
  if (r.eng > 0.82) return { kind: "trending", label: `🔥 热度飙升 · ${emojiFor(r.c.tags[0])} #${r.c.tags[0]}`, similarity: sim };
  if (shared) return { kind: "interest", label: `因为你喜欢 #${shared} · 相似度 ${sim.toFixed(2)}`, similarity: sim };
  return { kind: "explore", label: `🌈 探索新兴趣 · #${r.c.tags[0]}`, similarity: sim };
}

/** 热门: engagement with Hacker-News-style gravity. */
export function rankHot(opts: { exclude?: Iterable<string>; limit?: number } = {}): Ranked[] {
  const exclude = new Set(opts.exclude ?? []);
  const now = Date.now();
  return loadCandidates()
    .filter((c) => !exclude.has(c.id))
    .map((c) => {
      const age = (now - c.createdAt.getTime()) / HOUR;
      const score = (c.likeCount + 2 * c.saveCount + 3 * c.commentCount + 1) / Math.pow(age + 2, 0.9);
      return { c, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, opts.limit ?? 12)
    .map(({ c, score }) => ({
      id: c.id,
      score: Number(score.toFixed(3)),
      why: { kind: "trending" as const, label: `🔥 热度 ${Math.round(score)} · ${c.likeCount} 赞`, similarity: 0 },
    }));
}

/** 关注: newest posts from people you follow. */
export function rankFollowing(userId: string, opts: { exclude?: Iterable<string>; limit?: number } = {}): Ranked[] {
  const exclude = new Set(opts.exclude ?? []);
  const following = db
    .select({ id: schema.follows.followeeId })
    .from(schema.follows)
    .where(eq(schema.follows.followerId, userId))
    .all()
    .map((r) => r.id);
  if (!following.length) return [];
  return db
    .select({ id: schema.posts.id, createdAt: schema.posts.createdAt, name: schema.users.name })
    .from(schema.posts)
    .innerJoin(schema.users, eq(schema.users.id, schema.posts.authorId))
    .where(inArray(schema.posts.authorId, following))
    .orderBy(desc(schema.posts.createdAt))
    .all()
    .filter((p) => !exclude.has(p.id))
    .slice(0, opts.limit ?? 12)
    .map((p) => ({ id: p.id, score: p.createdAt.getTime(), why: { kind: "following" as const, label: `你关注的 ${p.name}`, similarity: 0 } }));
}

/**
 * Recompute a user's taste vector: profile (weight 1) blended with recently liked (0.3·0.9^i)
 * and saved (0.45·0.9^i) posts, newest first — two likes already tilt the feed visibly. Called after every like / save toggle.
 */
export function refreshTaste(userId: string): Vec | null {
  const user = db.query.users.findFirst({ where: eq(schema.users.id, userId) }).sync();
  if (!user) return null;
  const profile = fromBuffer(user.profileEmbedding);
  const liked = db
    .select({ id: schema.posts.id, embedding: schema.posts.embedding })
    .from(schema.likes)
    .innerJoin(schema.posts, eq(schema.posts.id, schema.likes.postId))
    .where(eq(schema.likes.userId, userId))
    .orderBy(desc(schema.likes.createdAt))
    .limit(20)
    .all();
  const saved = db
    .select({ id: schema.posts.id, embedding: schema.posts.embedding })
    .from(schema.saves)
    .innerJoin(schema.posts, eq(schema.posts.id, schema.saves.postId))
    .where(eq(schema.saves.userId, userId))
    .orderBy(desc(schema.saves.createdAt))
    .limit(20)
    .all();
  const parts: { v: Vec; w: number }[] = [];
  if (profile) parts.push({ v: profile, w: 1 });
  liked.forEach((p, i) => {
    const v = postVec(p.id, p.embedding);
    if (v) parts.push({ v, w: 0.3 * Math.pow(0.9, i) });
  });
  saved.forEach((p, i) => {
    const v = postVec(p.id, p.embedding);
    if (v) parts.push({ v, w: 0.45 * Math.pow(0.9, i) });
  });
  const taste = blend(parts);
  if (taste) db.update(schema.users).set({ tasteEmbedding: toBuffer(taste) }).where(eq(schema.users.id, userId)).run();
  return taste;
}

/** Users whose taste is close to a post — used to push a "new post you may like" nudge. */
export function matchingUsersForPost(postVecValue: Vec, excludeUserId: string, threshold = 0.5) {
  return db
    .select({ id: schema.users.id, taste: schema.users.tasteEmbedding })
    .from(schema.users)
    .all()
    .filter((u) => u.id !== excludeUserId)
    .map((u) => ({ id: u.id, sim: cosine(fromBuffer(u.taste), postVecValue) }))
    .filter((u) => u.sim >= threshold)
    .sort((a, b) => b.sim - a.sim);
}

/** "More like this": nearest neighbours of a post in embedding space. */
export function similarPosts(postId: string, limit = 6): { id: string; similarity: number }[] {
  const all = loadCandidates();
  const target = all.find((c) => c.id === postId);
  if (!target?.vec) return [];
  return all
    .filter((c) => c.id !== postId)
    .map((c) => ({ id: c.id, similarity: Number(cosine(target.vec, c.vec).toFixed(2)) }))
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, limit);
}
