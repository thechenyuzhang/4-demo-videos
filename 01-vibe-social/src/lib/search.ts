import "server-only";
import { db, schema } from "@/db";
import { cosine, fromBuffer } from "@/lib/vectors";
import { embedQuery } from "@/lib/ai/embed";
import { getPostCards, toLite } from "@/lib/queries";

/**
 * Hybrid semantic search: cosine(query embedding, item embedding) + a small lexical bonus when the
 * query (or one of its 2-char shingles) literally appears in the title / tags. Works on posts, people
 * and circles at once.
 */
export async function semanticSearch(q: string, viewerId: string) {
  const t0 = performance.now();
  const qv = await embedQuery(q);
  const terms = shingles(q);
  const lexical = (text: string) => {
    if (!terms.length) return 0;
    const hits = terms.filter((t) => text.includes(t)).length;
    return Math.min(0.08, (hits / terms.length) * 0.1);
  };

  const posts = db
    .select({ id: schema.posts.id, title: schema.posts.title, tags: schema.posts.tags, embedding: schema.posts.embedding })
    .from(schema.posts)
    .all()
    .map((p) => {
      const sim = cosine(qv, fromBuffer(p.embedding));
      return { id: p.id, sim, score: sim + lexical(`${p.title} ${p.tags.join(" ")}`) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 12)
    .filter((p, i) => i < 4 || p.sim > 0.38);

  const users = db
    .select()
    .from(schema.users)
    .all()
    .filter((u) => u.onboarded && u.id !== viewerId)
    .map((u) => {
      const sim = cosine(qv, fromBuffer(u.profileEmbedding));
      return { user: { ...toLite(u), bio: u.bio, interests: u.interests }, sim, score: sim + lexical(`${u.name} ${u.interests.join(" ")}`) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  const circles = db
    .select()
    .from(schema.circles)
    .all()
    .map((c) => {
      const sim = cosine(qv, fromBuffer(c.embedding));
      return { circle: { id: c.id, slug: c.slug, name: c.name, emoji: c.emoji, cover: c.cover, description: c.description }, sim, score: sim + lexical(`${c.name} ${c.tags.join(" ")}`) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  const cards = getPostCards(posts.map((p) => p.id), viewerId);
  const simById = new Map(posts.map((p) => [p.id, p.sim]));
  return {
    query: q,
    posts: cards.map((c) => ({ ...c, why: { kind: "interest" as const, label: `语义相似度 ${simById.get(c.id)!.toFixed(2)}`, similarity: Number(simById.get(c.id)!.toFixed(2)) } })),
    users: users.map((u) => ({ ...u, sim: Number(u.sim.toFixed(2)) })),
    circles: circles.map((c) => ({ ...c, sim: Number(c.sim.toFixed(2)) })),
    tookMs: Math.round(performance.now() - t0),
  };
}

function shingles(q: string) {
  const s = q.replace(/[\s#，。,.!?？！、]/g, "");
  if (s.length <= 2) return s ? [s] : [];
  const out: string[] = [];
  for (let i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2));
  return out;
}
