import "server-only";
import { and, asc, count, desc, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { cosine, fromBuffer } from "@/lib/vectors";
import { RADAR_DIMENSIONS, interestOf } from "@/lib/interests";
import type {
  CircleCardData,
  CircleMessageData,
  CommentData,
  ConversationSummary,
  DMMessageData,
  MatchData,
  NotificationData,
  PostCardData,
  PostDetailData,
  UserLite,
  Why,
} from "@/lib/types";

const { users, posts, circles, likes, saves, follows, circleMembers, comments, notifications, conversations, messages, circleMessages } = schema;

export function toLite(u: { id: string; handle: string; name: string; avatar: string }): UserLite {
  return { id: u.id, handle: u.handle, name: u.name, avatar: u.avatar };
}

// ─── posts ──────────────────────────────────────────────────────────────────────────────

export function getPostCards(ids: string[], viewerId: string | null, whys?: Map<string, Why>): PostCardData[] {
  if (!ids.length) return [];
  const rows = db
    .select({ p: posts, u: users, c: circles })
    .from(posts)
    .innerJoin(users, eq(users.id, posts.authorId))
    .leftJoin(circles, eq(circles.id, posts.circleId))
    .where(inArray(posts.id, ids))
    .all();
  const likedSet = new Set(
    viewerId
      ? db.select({ id: likes.postId }).from(likes).where(and(eq(likes.userId, viewerId), inArray(likes.postId, ids))).all().map((r) => r.id)
      : [],
  );
  const savedSet = new Set(
    viewerId
      ? db.select({ id: saves.postId }).from(saves).where(and(eq(saves.userId, viewerId), inArray(saves.postId, ids))).all().map((r) => r.id)
      : [],
  );
  const byId = new Map<string, PostCardData>(
    rows.map(({ p, u, c }) => [
      p.id,
      {
        id: p.id,
        title: p.title,
        cover: p.cover,
        coverRatio: p.coverRatio / 1000,
        tags: p.tags,
        likeCount: p.likeCount,
        saveCount: p.saveCount,
        commentCount: p.commentCount,
        createdAt: p.createdAt.getTime(),
        author: toLite(u),
        circle: c ? { id: c.id, slug: c.slug, name: c.name, emoji: c.emoji } : null,
        liked: likedSet.has(p.id),
        saved: savedSet.has(p.id),
        aiAssisted: p.aiAssisted,
        why: whys?.get(p.id),
      },
    ]),
  );
  return ids.map((id) => byId.get(id)).filter((x): x is PostCardData => !!x);
}

export function getPostDetail(id: string, viewerId: string): PostDetailData | null {
  const card = getPostCards([id], viewerId)[0];
  if (!card) return null;
  const p = db.select({ body: posts.body, viewCount: posts.viewCount }).from(posts).where(eq(posts.id, id)).get()!;
  const following = !!db
    .select()
    .from(follows)
    .where(and(eq(follows.followerId, viewerId), eq(follows.followeeId, card.author.id)))
    .get();
  return { ...card, body: p.body, viewCount: p.viewCount, comments: getComments(id), followingAuthor: following };
}

export function getComments(postId: string): CommentData[] {
  const rows = db
    .select({ c: comments, u: users })
    .from(comments)
    .innerJoin(users, eq(users.id, comments.authorId))
    .where(eq(comments.postId, postId))
    .orderBy(asc(comments.createdAt))
    .all();
  const nodes = new Map<string, CommentData & { parentId: string | null }>();
  for (const { c, u } of rows) {
    nodes.set(c.id, { id: c.id, body: c.body, createdAt: c.createdAt.getTime(), author: toLite(u), replies: [], parentId: c.parentId });
  }
  const roots: CommentData[] = [];
  for (const n of nodes.values()) {
    const parent = n.parentId ? nodes.get(n.parentId) : null;
    if (parent) parent.replies.push(n);
    else roots.push(n);
  }
  // newest threads first, replies chronological
  return roots.reverse().map(strip);
  function strip(n: CommentData & { parentId?: string | null }): CommentData {
    return { id: n.id, body: n.body, createdAt: n.createdAt, author: n.author, replies: n.replies.map(strip) };
  }
}

export function getPostsByAuthor(userId: string, viewerId: string) {
  const ids = db.select({ id: posts.id }).from(posts).where(eq(posts.authorId, userId)).orderBy(desc(posts.createdAt)).all().map((r) => r.id);
  return getPostCards(ids, viewerId);
}

export function getSavedPosts(userId: string, viewerId: string) {
  const ids = db.select({ id: saves.postId }).from(saves).where(eq(saves.userId, userId)).orderBy(desc(saves.createdAt)).all().map((r) => r.id);
  return getPostCards(ids, viewerId);
}

export function getLikedPosts(userId: string, viewerId: string) {
  const ids = db.select({ id: likes.postId }).from(likes).where(eq(likes.userId, userId)).orderBy(desc(likes.createdAt)).all().map((r) => r.id);
  return getPostCards(ids, viewerId);
}

export function getCirclePosts(circleId: string, viewerId: string) {
  const ids = db.select({ id: posts.id }).from(posts).where(eq(posts.circleId, circleId)).orderBy(desc(posts.createdAt)).all().map((r) => r.id);
  return getPostCards(ids, viewerId);
}

// ─── trending ───────────────────────────────────────────────────────────────────────────

export function getTrendingTags(limit = 8) {
  const rows = db.select({ tags: posts.tags, likes: posts.likeCount, comments: posts.commentCount, createdAt: posts.createdAt }).from(posts).all();
  const now = Date.now();
  const score = new Map<string, { score: number; posts: number }>();
  for (const r of rows) {
    const decay = Math.exp(-(now - r.createdAt.getTime()) / (7 * 86_400_000));
    for (const t of r.tags) {
      const cur = score.get(t) ?? { score: 0, posts: 0 };
      cur.score += (Math.log1p(r.likes) + r.comments) * decay;
      cur.posts += 1;
      score.set(t, cur);
    }
  }
  return [...score.entries()]
    .filter(([, v]) => v.posts >= 2)
    .sort((a, b) => b[1].score - a[1].score)
    .slice(0, limit)
    .map(([tag, v]) => ({ tag, posts: v.posts, heat: Math.round(v.score * 10) }));
}

// ─── circles ────────────────────────────────────────────────────────────────────────────

export function getCircles(viewerId: string): CircleCardData[] {
  const rows = db.select().from(circles).all();
  const memberRows = db
    .select({ circleId: circleMembers.circleId, u: users })
    .from(circleMembers)
    .innerJoin(users, eq(users.id, circleMembers.userId))
    .orderBy(desc(circleMembers.createdAt))
    .all();
  const postCounts = new Map(
    db.select({ id: posts.circleId, n: count() }).from(posts).groupBy(posts.circleId).all().map((r) => [r.id, r.n]),
  );
  const viewer = db.select({ taste: users.tasteEmbedding }).from(users).where(eq(users.id, viewerId)).get();
  const taste = fromBuffer(viewer?.taste);
  return rows.map((c) => {
    const ms = memberRows.filter((m) => m.circleId === c.id);
    return {
      id: c.id,
      slug: c.slug,
      name: c.name,
      emoji: c.emoji,
      description: c.description,
      cover: c.cover,
      tags: c.tags,
      hostName: c.hostName,
      hostEmoji: c.hostEmoji,
      memberCount: ms.length,
      postCount: postCounts.get(c.id) ?? 0,
      joined: ms.some((m) => m.u.id === viewerId),
      members: ms.slice(0, 5).map((m) => toLite(m.u)),
      similarity: Number(cosine(taste, fromBuffer(c.embedding)).toFixed(2)),
    };
  });
}

export function getCircleBySlug(slug: string, viewerId: string) {
  const c = getCircles(viewerId).find((x) => x.slug === slug);
  if (!c) return null;
  const row = db.select({ hostPersona: circles.hostPersona }).from(circles).where(eq(circles.id, c.id)).get()!;
  const allMembers = db
    .select({ u: users })
    .from(circleMembers)
    .innerJoin(users, eq(users.id, circleMembers.userId))
    .where(eq(circleMembers.circleId, c.id))
    .orderBy(desc(circleMembers.createdAt))
    .all()
    .map((r) => toLite(r.u));
  return { ...c, hostPersona: row.hostPersona, allMembers };
}

export function getCircleMessages(circleId: string, limit = 60): CircleMessageData[] {
  return db
    .select({ m: circleMessages, u: users })
    .from(circleMessages)
    .leftJoin(users, eq(users.id, circleMessages.authorId))
    .where(eq(circleMessages.circleId, circleId))
    .orderBy(desc(circleMessages.createdAt))
    .limit(limit)
    .all()
    .reverse()
    .map(({ m, u }) => ({ id: m.id, body: m.body, createdAt: m.createdAt.getTime(), author: u ? toLite(u) : null }));
}

// ─── people / matching ──────────────────────────────────────────────────────────────────

/** Map a cosine similarity (≈0.35–0.85 for this embedding model) to a friendly match %. */
export function matchPercent(sim: number) {
  const p = (sim - 0.3) / (0.82 - 0.3);
  return Math.round(Math.max(0.35, Math.min(0.99, p)) * 100);
}

export function getMatches(viewerId: string, limit = 12): MatchData[] {
  const me = db.select().from(users).where(eq(users.id, viewerId)).get();
  if (!me) return [];
  const mine = fromBuffer(me.tasteEmbedding) ?? fromBuffer(me.profileEmbedding);
  const followingSet = new Set(
    db.select({ id: follows.followeeId }).from(follows).where(eq(follows.followerId, viewerId)).all().map((r) => r.id),
  );
  return db
    .select()
    .from(users)
    .where(and(ne(users.id, viewerId), eq(users.onboarded, true)))
    .all()
    .map((u) => {
      // blend of embedding similarity (taste) and explicit interest overlap (Jaccard)
      const sim = cosine(mine, fromBuffer(u.tasteEmbedding) ?? fromBuffer(u.profileEmbedding));
      const shared = u.interests.filter((i) => me.interests.includes(i));
      const jaccard = shared.length / new Set([...u.interests, ...me.interests]).size;
      const score = 0.75 * sim + 0.25 * (0.4 + jaccard * 0.6);
      return {
        user: { ...toLite(u), bio: u.bio, city: u.city, interests: u.interests, title: u.persona?.title ?? null },
        score: Number(score.toFixed(3)),
        percent: matchPercent(score),
        shared,
        following: followingSet.has(u.id),
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export function getProfile(handle: string, viewerId: string) {
  const u = db.select().from(users).where(eq(users.handle, handle)).get();
  if (!u) return null;
  const followers = db.select({ n: count() }).from(follows).where(eq(follows.followeeId, u.id)).get()!.n;
  const followingN = db.select({ n: count() }).from(follows).where(eq(follows.followerId, u.id)).get()!.n;
  const likesReceived = db.select({ n: sql<number>`coalesce(sum(${posts.likeCount}),0)` }).from(posts).where(eq(posts.authorId, u.id)).get()!.n;
  const isFollowing = !!db.select().from(follows).where(and(eq(follows.followerId, viewerId), eq(follows.followeeId, u.id))).get();
  const myCircles = db
    .select({ c: circles })
    .from(circleMembers)
    .innerJoin(circles, eq(circles.id, circleMembers.circleId))
    .where(eq(circleMembers.userId, u.id))
    .all()
    .map(({ c }) => ({ id: c.id, slug: c.slug, name: c.name, emoji: c.emoji }));
  const me = viewerId === u.id ? null : db.select().from(users).where(eq(users.id, viewerId)).get();
  const sim = me ? cosine(fromBuffer(me.tasteEmbedding), fromBuffer(u.tasteEmbedding)) : null;
  return {
    user: { ...toLite(u), bio: u.bio, city: u.city, interests: u.interests, persona: u.persona, createdAt: u.createdAt.getTime() },
    stats: { followers, following: followingN, likesReceived },
    isFollowing,
    isMe: viewerId === u.id,
    circles: myCircles,
    matchPercent: sim !== null ? matchPercent(sim) : null,
  };
}

// ─── notifications ──────────────────────────────────────────────────────────────────────

export function getNotifications(userId: string, limit = 30): NotificationData[] {
  return db
    .select({ n: notifications, a: users })
    .from(notifications)
    .leftJoin(users, eq(users.id, notifications.actorId))
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(limit)
    .all()
    .map(({ n, a }) => ({
      id: n.id,
      type: n.type,
      text: n.text,
      href: n.href,
      createdAt: n.createdAt.getTime(),
      read: !!n.readAt,
      actor: a ? { id: a.id, name: a.name, avatar: a.avatar } : null,
    }));
}

export function unreadNotificationCount(userId: string) {
  return db.select({ n: count() }).from(notifications).where(and(eq(notifications.userId, userId), isNull(notifications.readAt))).get()!.n;
}

// ─── messages ───────────────────────────────────────────────────────────────────────────

export function getConversations(userId: string): ConversationSummary[] {
  const convs = db
    .select()
    .from(conversations)
    .where(or(eq(conversations.userA, userId), eq(conversations.userB, userId)))
    .orderBy(desc(conversations.updatedAt))
    .all();
  if (!convs.length) return [];
  const otherIds = convs.map((c) => (c.userA === userId ? c.userB : c.userA));
  const others = new Map(db.select().from(users).where(inArray(users.id, otherIds)).all().map((u) => [u.id, toLite(u)]));
  return convs.map((c) => {
    const last = db.select().from(messages).where(eq(messages.conversationId, c.id)).orderBy(desc(messages.createdAt)).limit(1).get();
    const unread = db
      .select({ n: count() })
      .from(messages)
      .where(and(eq(messages.conversationId, c.id), ne(messages.senderId, userId), isNull(messages.readAt)))
      .get()!.n;
    return {
      id: c.id,
      other: others.get(c.userA === userId ? c.userB : c.userA)!,
      lastMessage: last ? { body: last.body, senderId: last.senderId, createdAt: last.createdAt.getTime() } : null,
      unread,
      updatedAt: c.updatedAt.getTime(),
    };
  });
}

export function unreadDMCount(userId: string) {
  return getConversations(userId).reduce((n, c) => n + c.unread, 0);
}

export function getConversation(id: string, userId: string) {
  const c = db.select().from(conversations).where(eq(conversations.id, id)).get();
  if (!c || (c.userA !== userId && c.userB !== userId)) return null;
  const otherId = c.userA === userId ? c.userB : c.userA;
  const other = db.select().from(users).where(eq(users.id, otherId)).get()!;
  const msgs: DMMessageData[] = db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, id))
    .orderBy(asc(messages.createdAt))
    .all()
    .map((m) => ({ id: m.id, senderId: m.senderId, body: m.body, createdAt: m.createdAt.getTime() }));
  return { id: c.id, other: { ...toLite(other), bio: other.bio, interests: other.interests }, messages: msgs };
}

// ─── interest radar ─────────────────────────────────────────────────────────────────────

/** Interest radar: declared interests (×3) + tags of authored (×1.5), saved (×1) and liked (×0.6) posts. */
export function getInterestRadar(userId: string) {
  const u = db.select({ interests: users.interests }).from(users).where(eq(users.id, userId)).get();
  const score = new Map<string, number>(RADAR_DIMENSIONS.map((d) => [d.key, 0]));
  const add = (tag: string, w: number) => {
    const i = interestOf(tag);
    if (i) score.set(i.dim, (score.get(i.dim) ?? 0) + w);
  };
  u?.interests.forEach((t) => add(t, 3));
  db.select({ tags: posts.tags }).from(posts).where(eq(posts.authorId, userId)).all().forEach((p) => p.tags.forEach((t) => add(t, 1.5)));
  db.select({ tags: posts.tags }).from(saves).innerJoin(posts, eq(posts.id, saves.postId)).where(eq(saves.userId, userId)).all().forEach((p) => p.tags.forEach((t) => add(t, 1)));
  db.select({ tags: posts.tags }).from(likes).innerJoin(posts, eq(posts.id, likes.postId)).where(eq(likes.userId, userId)).all().forEach((p) => p.tags.forEach((t) => add(t, 0.6)));
  const max = Math.max(...score.values(), 1);
  // sqrt-compress so secondary interests stay visible next to a dominant one; 0.15 floor keeps the polygon readable
  return RADAR_DIMENSIONS.map((d) => ({ key: d.key, label: d.label, value: 0.15 + 0.85 * Math.sqrt((score.get(d.key) ?? 0) / max) }));
}
