/**
 * Deterministic seed / reset. Used by `npm run db:seed` (CLI) and POST /api/admin/reset.
 *
 * Embeddings come from a committed int8-quantised cache (src/db/seed/embeddings.json) keyed by a
 * hash of the embedded text, so a reset is instant and works offline. Missing entries (e.g. after
 * editing seed content) are computed with Ollama and written back to the cache.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import type { DB } from "../index";
import * as s from "../schema";
import { SEED_USERS } from "./users";
import { SEED_CIRCLES } from "./circles";
import { SEED_POSTS } from "./posts";
import { SEED_CIRCLE_MESSAGES, SEED_CONVERSATIONS } from "./chatter";
import type { CoverAspect } from "./types";
import { blend, cosine, dequantize, quantize, toBuffer, type Vec } from "@/lib/vectors";
import { circleEmbeddingText, embedDocuments, postEmbeddingText, userEmbeddingText } from "@/lib/ai/embed";

const CACHE_FILE = path.resolve(process.cwd(), "src/db/seed/embeddings.json");

export const RATIO: Record<CoverAspect, number> = { "2:3": 667, "1:1": 1000, "3:2": 1500 };

function hash(text: string) {
  return crypto.createHash("sha1").update(text).digest("hex").slice(0, 16);
}

/** Deterministic PRNG (mulberry32). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function loadEmbeddings(texts: string[]): Promise<Vec[]> {
  const cache: Record<string, string> = fs.existsSync(CACHE_FILE)
    ? JSON.parse(fs.readFileSync(CACHE_FILE, "utf8"))
    : {};
  const keys = texts.map(hash);
  const missing = [...new Set(keys.filter((k) => !cache[k]))];
  if (missing.length) {
    const toEmbed = missing.map((k) => texts[keys.indexOf(k)]);
    console.log(`[seed] computing ${toEmbed.length} embeddings with Ollama…`);
    const vecs = await embedDocuments(toEmbed);
    missing.forEach((k, i) => (cache[k] = quantize(vecs[i])));
    const used = new Set(keys);
    const pruned = Object.fromEntries(Object.entries(cache).filter(([k]) => used.has(k)));
    fs.writeFileSync(CACHE_FILE, JSON.stringify(pruned, null, 0));
  }
  return keys.map((k) => dequantize(cache[k]));
}

export async function seedDatabase(db: DB) {
  const t0 = Date.now();
  const now = Date.now();
  const H = 3_600_000;
  const rand = rng(20261207);

  // ---- embeddings (cached) -------------------------------------------------------------
  const userTexts = SEED_USERS.map((u) => userEmbeddingText(u));
  const circleTexts = SEED_CIRCLES.map((c) => circleEmbeddingText(c));
  const postTexts = SEED_POSTS.map((p) => postEmbeddingText(p));
  const all = await loadEmbeddings([...userTexts, ...circleTexts, ...postTexts]);
  const userVec = new Map(SEED_USERS.map((u, i) => [u.id, all[i]]));
  const circleVec = new Map(SEED_CIRCLES.map((c, i) => [c.slug, all[userTexts.length + i]]));
  const postVec = new Map(SEED_POSTS.map((p, i) => [p.id, all[userTexts.length + circleTexts.length + i]]));

  db.transaction((tx) => {
    // ---- wipe (children first) ---------------------------------------------------------
    for (const t of [
      s.notifications, s.messages, s.conversations, s.circleMessages, s.follows, s.comments,
      s.saves, s.likes, s.posts, s.circleMembers, s.circles, s.users,
    ]) tx.delete(t).run();

    // ---- users ---------------------------------------------------------------------------
    for (const u of SEED_USERS) {
      const v = userVec.get(u.id)!;
      tx.insert(s.users).values({
        id: u.id, handle: u.handle, name: u.name, avatar: `/seed/avatars/${u.id}.webp`,
        bio: u.bio, city: u.city, interests: u.interests,
        persona: { nickname: u.name, title: u.title, bio: u.bio, keywords: u.vibe, emoji: "" },
        profileEmbedding: toBuffer(v), tasteEmbedding: toBuffer(v),
        onboarded: true, isSeed: true, createdAt: new Date(now - 400 * H),
      }).run();
    }

    // ---- circles -------------------------------------------------------------------------
    for (const c of SEED_CIRCLES) {
      tx.insert(s.circles).values({
        id: `c_${c.slug}`, slug: c.slug, name: c.name, emoji: c.emoji, description: c.description,
        cover: `/seed/circles/${c.slug}.webp`, tags: c.tags, hostName: c.hostName, hostEmoji: c.hostEmoji,
        hostPersona: c.hostPersona, embedding: toBuffer(circleVec.get(c.slug)!), createdAt: new Date(now - 500 * H),
      }).run();
    }

    // ---- memberships: interest overlap + embedding affinity + circle post authors ---------
    const members = new Set<string>();
    for (const u of SEED_USERS) {
      for (const c of SEED_CIRCLES) {
        const overlap = c.tags.some((t) => u.interests.includes(t));
        const sim = cosine(userVec.get(u.id)!, circleVec.get(c.slug)!);
        if (overlap || sim > 0.62) members.add(`${c.slug}|${u.id}`);
      }
    }
    for (const p of SEED_POSTS) if (p.circle) members.add(`${p.circle}|${p.author}`);
    for (const key of members) {
      const [slug, userId] = key.split("|");
      tx.insert(s.circleMembers).values({ circleId: `c_${slug}`, userId, createdAt: new Date(now - (300 + rand() * 90) * H) }).run();
    }

    // ---- posts + comments ----------------------------------------------------------------
    const postTime = new Map<string, number>();
    for (const p of SEED_POSTS) {
      const created = now - p.hoursAgo * H - Math.floor(rand() * 40) * 60_000;
      postTime.set(p.id, created);
      tx.insert(s.posts).values({
        id: p.id, authorId: p.author, circleId: p.circle ? `c_${p.circle}` : null, title: p.title, body: p.body,
        cover: `/seed/posts/${p.id}.webp`, coverRatio: RATIO[p.aspect], tags: p.tags,
        embedding: toBuffer(postVec.get(p.id)!), createdAt: new Date(created),
      }).run();
      let k = 0;
      for (const c of p.comments) {
        const cid = `${p.id}_c${++k}`;
        const ct = Math.min(now - 60_000, created + (20 + rand() * 600) * 60_000);
        tx.insert(s.comments).values({ id: cid, postId: p.id, authorId: c.author, body: c.body, createdAt: new Date(ct) }).run();
        for (const r of c.replies ?? []) {
          tx.insert(s.comments).values({
            id: `${p.id}_c${++k}`, postId: p.id, authorId: r.author, parentId: cid, body: r.body,
            createdAt: new Date(Math.min(now - 30_000, ct + (5 + rand() * 120) * 60_000)),
          }).run();
        }
      }
    }

    // ---- follows: shared interests (≥2) or high profile similarity -------------------------
    const followPairs: [string, string][] = [];
    for (const a of SEED_USERS) {
      for (const b of SEED_USERS) {
        if (a.id === b.id) continue;
        const shared = a.interests.filter((i) => b.interests.includes(i)).length;
        const sim = cosine(userVec.get(a.id)!, userVec.get(b.id)!);
        if (shared >= 2 || (shared === 1 && rand() < 0.35) || sim > 0.8) followPairs.push([a.id, b.id]);
      }
    }
    for (const [a, b] of followPairs) {
      tx.insert(s.follows).values({ followerId: a, followeeId: b, createdAt: new Date(now - (100 + rand() * 250) * H) }).run();
    }

    // ---- likes & saves: each user engages with the posts closest to their taste ----------
    const likeCount = new Map<string, number>();
    const saveCount = new Map<string, number>();
    const liked = new Map<string, string[]>();
    for (const u of SEED_USERS) {
      const uv = userVec.get(u.id)!;
      const ranked = SEED_POSTS.filter((p) => p.author !== u.id)
        .map((p) => ({ p, score: cosine(uv, postVec.get(p.id)!) + rand() * 0.08 }))
        .sort((x, y) => y.score - x.score);
      const nLikes = 10 + Math.floor(rand() * 8);
      const mine: string[] = [];
      ranked.slice(0, nLikes).forEach(({ p }, i) => {
        const at = Math.min(now - 60_000, postTime.get(p.id)! + (30 + rand() * 900) * 60_000);
        tx.insert(s.likes).values({ userId: u.id, postId: p.id, createdAt: new Date(at) }).run();
        likeCount.set(p.id, (likeCount.get(p.id) ?? 0) + 1);
        mine.push(p.id);
        if (i < 4) {
          tx.insert(s.saves).values({ userId: u.id, postId: p.id, createdAt: new Date(at) }).run();
          saveCount.set(p.id, (saveCount.get(p.id) ?? 0) + 1);
        }
      });
      liked.set(u.id, mine);
    }

    // Counters = real seeded rows + a deterministic "rest of the community" baseline so the
    // showcase feels alive. Every new like/save/comment from the app is a real +1 on top.
    for (const p of SEED_POSTS) {
      const base = Math.floor(Math.pow(rand(), 2.2) * 900) + 18;
      const comments = p.comments.reduce((n, c) => n + 1 + (c.replies?.length ?? 0), 0);
      tx.update(s.posts).set({
        likeCount: base + (likeCount.get(p.id) ?? 0),
        saveCount: Math.floor(base * (0.18 + rand() * 0.25)) + (saveCount.get(p.id) ?? 0),
        commentCount: comments,
        viewCount: base * (8 + Math.floor(rand() * 9)),
      }).where(eq(s.posts.id, p.id)).run();
    }

    // ---- taste vectors: profile blended with liked posts ---------------------------------
    for (const u of SEED_USERS) {
      const parts = [{ v: userVec.get(u.id)!, w: 1 }, ...liked.get(u.id)!.slice(0, 12).map((id) => ({ v: postVec.get(id)!, w: 0.08 }))];
      const taste = blend(parts)!;
      tx.update(s.users).set({ tasteEmbedding: toBuffer(taste) }).where(eq(s.users.id, u.id)).run();
    }

    // ---- circle discussions ----------------------------------------------------------------
    SEED_CIRCLE_MESSAGES.forEach((m, i) => {
      tx.insert(s.circleMessages).values({
        id: `cm_seed_${i}`, circleId: `c_${m.circle}`, authorId: m.author === "host" ? null : m.author,
        body: m.body, createdAt: new Date(now - m.minutesAgo * 60_000),
      }).run();
    });

    // ---- DMs ------------------------------------------------------------------------------
    SEED_CONVERSATIONS.forEach((c, i) => {
      const [a, b] = [c.a, c.b].sort();
      const id = `dm_seed_${i}`;
      const last = Math.min(...c.messages.map((m) => m.minutesAgo));
      tx.insert(s.conversations).values({ id, userA: a, userB: b, updatedAt: new Date(now - last * 60_000), createdAt: new Date(now - 3000 * 60_000) }).run();
      c.messages.forEach((m, j) => {
        tx.insert(s.messages).values({
          id: `${id}_m${j}`, conversationId: id, senderId: m.from, body: m.body,
          readAt: new Date(now - m.minutesAgo * 60_000 + 30_000), createdAt: new Date(now - m.minutesAgo * 60_000),
        }).run();
      });
    });

    // ---- a few unread notifications for seeded users (their bell is not empty) -------------
    let n = 0;
    for (const p of SEED_POSTS) {
      for (const c of p.comments.slice(0, 1)) {
        const author = SEED_USERS.find((u) => u.id === c.author)!;
        tx.insert(s.notifications).values({
          id: `n_seed_${++n}`, userId: p.author, actorId: c.author, type: "comment", postId: p.id,
          text: `${author.name} 评论了你的笔记「${p.title}」：${c.body.slice(0, 30)}`,
          href: `/post/${p.id}`, createdAt: new Date(Math.min(now - 120_000, postTime.get(p.id)! + 3 * H)),
          readAt: p.hoursAgo > 30 ? new Date(now - H) : null,
        }).run();
      }
    }
  });

  console.log(`[seed] done in ${Date.now() - t0} ms — ${SEED_USERS.length} users, ${SEED_CIRCLES.length} circles, ${SEED_POSTS.length} posts`);
}
