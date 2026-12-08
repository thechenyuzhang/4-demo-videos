"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { and, eq, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { clearSession, getSessionUserId, requireUserId, setSession } from "@/lib/session";
import { newId, notify, publishPostStats } from "@/lib/notify";
import { publish } from "@/lib/realtime";
import { matchingUsersForPost, refreshTaste } from "@/lib/recommender";
import { embedDocument, postEmbeddingText, userEmbeddingText } from "@/lib/ai/embed";
import { addressesHost, runCircleHost } from "@/lib/ai/circle-host";
import { cosine, fromBuffer, toBuffer } from "@/lib/vectors";
import { INTEREST_NAMES } from "@/lib/interests";
import type { CommentData, DMMessageData } from "@/lib/types";
import { matchPercent, toLite } from "@/lib/queries";
import { cleanTag } from "@/lib/utils";

const { users, posts, likes, saves, comments, follows, circleMembers, circles, circleMessages, conversations, messages, notifications } = schema;

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

function fail(error: unknown): { ok: false; error: string } {
  console.error("[action]", error);
  return { ok: false, error: error instanceof Error ? error.message : "操作失败" };
}

function userName(id: string) {
  return db.select({ name: users.name }).from(users).where(eq(users.id, id)).get()?.name ?? "有人";
}

// ─── auth ───────────────────────────────────────────────────────────────────────────────

export async function loginAs(userId: string) {
  const u = db.select().from(users).where(eq(users.id, userId)).get();
  if (!u) redirect("/login");
  await setSession(u.id);
  redirect(u.onboarded ? "/" : "/onboarding");
}

const createSchema = z.object({ name: z.string().trim().min(1).max(16), avatar: z.string().startsWith("/seed/") });

export async function createAccount(input: z.infer<typeof createSchema>) {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "昵称需要 1-16 个字" };
  const id = newId("u");
  const handle = `vibe${Math.floor(1000 + Math.random() * 9000)}`;
  db.insert(users).values({ id, handle, name: parsed.data.name, avatar: parsed.data.avatar }).run();
  await setSession(id);
  redirect("/onboarding");
}

export async function logout() {
  await clearSession();
  redirect("/login");
}

const onboardingSchema = z.object({
  interests: z.array(z.string()).min(3).max(10),
  persona: z.object({
    nickname: z.string().max(24),
    title: z.string().max(40),
    bio: z.string().max(200),
    keywords: z.array(z.string().max(16)).max(6),
    emoji: z.string().max(16),
  }),
  useNickname: z.boolean(),
  joinCircles: z.array(z.string()).max(10),
  followUsers: z.array(z.string()).max(20),
});

export async function completeOnboarding(input: z.infer<typeof onboardingSchema>): Promise<Result> {
  try {
    const userId = await requireUserId();
    const data = onboardingSchema.parse(input);
    const interests = data.interests.filter((i) => INTEREST_NAMES.includes(i));
    const bio = data.persona.bio;
    const vec = await embedDocument(userEmbeddingText({ interests, bio, title: data.persona.title }));
    db.update(users)
      .set({
        interests,
        bio,
        persona: data.persona,
        name: data.useNickname && data.persona.nickname ? data.persona.nickname : undefined,
        profileEmbedding: toBuffer(vec),
        tasteEmbedding: toBuffer(vec),
        onboarded: true,
      })
      .where(eq(users.id, userId))
      .run();
    for (const c of data.joinCircles) {
      db.insert(circleMembers).values({ circleId: c, userId }).onConflictDoNothing().run();
    }
    const me = userName(userId);
    for (const f of data.followUsers) {
      if (f === userId) continue;
      db.insert(follows).values({ followerId: userId, followeeId: f }).onConflictDoNothing().run();
      notify({ userId: f, actorId: userId, type: "follow", text: `${me} 关注了你`, href: `/u/${handleOf(userId)}` });
    }
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

function handleOf(id: string) {
  return db.select({ h: users.handle }).from(users).where(eq(users.id, id)).get()?.h ?? "";
}

export async function setAvatar(avatar: string): Promise<Result> {
  const userId = await requireUserId();
  if (!/^\/(seed|media)\//.test(avatar)) return { ok: false, error: "无效头像" };
  db.update(users).set({ avatar }).where(eq(users.id, userId)).run();
  return { ok: true };
}

// ─── engagement ─────────────────────────────────────────────────────────────────────────

export async function toggleLike(postId: string): Promise<Result<{ liked: boolean; likeCount: number }>> {
  try {
    const userId = await requireUserId();
    const existing = db.select().from(likes).where(and(eq(likes.userId, userId), eq(likes.postId, postId))).get();
    const post = db.select().from(posts).where(eq(posts.id, postId)).get();
    if (!post) return { ok: false, error: "笔记不存在" };
    if (existing) {
      db.delete(likes).where(and(eq(likes.userId, userId), eq(likes.postId, postId))).run();
      db.update(posts).set({ likeCount: sql`max(${posts.likeCount} - 1, 0)` }).where(eq(posts.id, postId)).run();
    } else {
      db.insert(likes).values({ userId, postId }).run();
      db.update(posts).set({ likeCount: sql`${posts.likeCount} + 1` }).where(eq(posts.id, postId)).run();
      notify({ userId: post.authorId, actorId: userId, type: "like", postId, text: `${userName(userId)} 赞了你的笔记「${post.title}」`, href: `/post/${postId}` });
    }
    refreshTaste(userId);
    const stats = publishPostStats(postId)!;
    return { ok: true, liked: !existing, likeCount: stats.likeCount };
  } catch (e) {
    return fail(e);
  }
}

export async function toggleSave(postId: string): Promise<Result<{ saved: boolean; saveCount: number }>> {
  try {
    const userId = await requireUserId();
    const existing = db.select().from(saves).where(and(eq(saves.userId, userId), eq(saves.postId, postId))).get();
    const post = db.select().from(posts).where(eq(posts.id, postId)).get();
    if (!post) return { ok: false, error: "笔记不存在" };
    if (existing) {
      db.delete(saves).where(and(eq(saves.userId, userId), eq(saves.postId, postId))).run();
      db.update(posts).set({ saveCount: sql`max(${posts.saveCount} - 1, 0)` }).where(eq(posts.id, postId)).run();
    } else {
      db.insert(saves).values({ userId, postId }).run();
      db.update(posts).set({ saveCount: sql`${posts.saveCount} + 1` }).where(eq(posts.id, postId)).run();
      notify({ userId: post.authorId, actorId: userId, type: "save", postId, text: `${userName(userId)} 收藏了你的笔记「${post.title}」`, href: `/post/${postId}` });
    }
    refreshTaste(userId);
    const stats = publishPostStats(postId)!;
    return { ok: true, saved: !existing, saveCount: stats.saveCount };
  } catch (e) {
    return fail(e);
  }
}

export async function addComment(postId: string, body: string, parentId?: string | null): Promise<Result<{ comment: CommentData }>> {
  try {
    const userId = await requireUserId();
    const text = body.trim().slice(0, 500);
    if (!text) return { ok: false, error: "评论不能为空" };
    const post = db.select().from(posts).where(eq(posts.id, postId)).get();
    if (!post) return { ok: false, error: "笔记不存在" };
    const id = newId("c");
    const createdAt = new Date();
    db.insert(comments).values({ id, postId, authorId: userId, parentId: parentId ?? null, body: text, createdAt }).run();
    db.update(posts).set({ commentCount: sql`${posts.commentCount} + 1` }).where(eq(posts.id, postId)).run();
    const me = db.select().from(users).where(eq(users.id, userId)).get()!;
    notify({ userId: post.authorId, actorId: userId, type: "comment", postId, text: `${me.name} 评论了你的笔记「${post.title}」：${text.slice(0, 30)}`, href: `/post/${postId}` });
    if (parentId) {
      const parent = db.select().from(comments).where(eq(comments.id, parentId)).get();
      if (parent && parent.authorId !== post.authorId) {
        notify({ userId: parent.authorId, actorId: userId, type: "comment", postId, text: `${me.name} 回复了你：${text.slice(0, 30)}`, href: `/post/${postId}` });
      }
    }
    publishPostStats(postId);
    return { ok: true, comment: { id, body: text, createdAt: createdAt.getTime(), author: toLite(me), replies: [] } };
  } catch (e) {
    return fail(e);
  }
}

export async function toggleFollow(targetId: string): Promise<Result<{ following: boolean }>> {
  try {
    const userId = await requireUserId();
    if (userId === targetId) return { ok: false, error: "不能关注自己" };
    const existing = db.select().from(follows).where(and(eq(follows.followerId, userId), eq(follows.followeeId, targetId))).get();
    if (existing) {
      db.delete(follows).where(and(eq(follows.followerId, userId), eq(follows.followeeId, targetId))).run();
    } else {
      db.insert(follows).values({ followerId: userId, followeeId: targetId }).run();
      notify({ userId: targetId, actorId: userId, type: "follow", text: `${userName(userId)} 关注了你`, href: `/u/${handleOf(userId)}` });
    }
    return { ok: true, following: !existing };
  } catch (e) {
    return fail(e);
  }
}

export async function recordView(postId: string) {
  db.update(posts).set({ viewCount: sql`${posts.viewCount} + 1` }).where(eq(posts.id, postId)).run();
}

// ─── circles ────────────────────────────────────────────────────────────────────────────

export async function toggleJoinCircle(circleId: string): Promise<Result<{ joined: boolean }>> {
  try {
    const userId = await requireUserId();
    const existing = db.select().from(circleMembers).where(and(eq(circleMembers.circleId, circleId), eq(circleMembers.userId, userId))).get();
    if (existing) {
      db.delete(circleMembers).where(and(eq(circleMembers.circleId, circleId), eq(circleMembers.userId, userId))).run();
    } else {
      db.insert(circleMembers).values({ circleId, userId }).run();
      const c = db.select().from(circles).where(eq(circles.id, circleId)).get();
      if (c) {
        const welcome = `欢迎新朋友 ${userName(userId)} 加入${c.name}！`;
        const id = newId("cm");
        const createdAt = new Date();
        db.insert(circleMessages).values({ id, circleId, authorId: null, body: `${c.hostEmoji} ${welcome}有问题随时 @圈主～`, createdAt }).run();
        publish(`circle:${circleId}`, {
          type: "circle-message",
          circleId,
          message: { id, body: `${c.hostEmoji} ${welcome}有问题随时 @圈主～`, createdAt: createdAt.getTime(), author: null },
        });
      }
    }
    return { ok: true, joined: !existing };
  } catch (e) {
    return fail(e);
  }
}

export async function sendCircleMessage(circleId: string, body: string): Promise<Result<{ id: string }>> {
  try {
    const userId = await requireUserId();
    const text = body.trim().slice(0, 500);
    if (!text) return { ok: false, error: "消息不能为空" };
    const c = db.select().from(circles).where(eq(circles.id, circleId)).get();
    if (!c) return { ok: false, error: "圈子不存在" };
    const me = db.select().from(users).where(eq(users.id, userId)).get()!;
    const id = newId("cm");
    const createdAt = new Date();
    db.insert(circleMessages).values({ id, circleId, authorId: userId, body: text, createdAt }).run();
    publish(`circle:${circleId}`, { type: "circle-message", circleId, message: { id, body: text, createdAt: createdAt.getTime(), author: toLite(me) } });
    if (addressesHost(text, c.hostName)) {
      after(() => runCircleHost(circleId, me.name));
    }
    return { ok: true, id };
  } catch (e) {
    return fail(e);
  }
}

// ─── direct messages ────────────────────────────────────────────────────────────────────

export async function openConversation(otherId: string, draft?: string) {
  const userId = await requireUserId();
  if (otherId === userId) redirect("/messages");
  const [a, b] = [userId, otherId].sort();
  let conv = db.select().from(conversations).where(and(eq(conversations.userA, a), eq(conversations.userB, b))).get();
  if (!conv) {
    const id = newId("dm");
    db.insert(conversations).values({ id, userA: a, userB: b, updatedAt: new Date() }).run();
    conv = db.select().from(conversations).where(eq(conversations.id, id)).get()!;
  }
  redirect(`/messages/${conv.id}${draft ? `?draft=${encodeURIComponent(draft)}` : ""}`);
}

export async function sendDM(conversationId: string, body: string): Promise<Result<{ message: DMMessageData }>> {
  try {
    const userId = await requireUserId();
    const text = body.trim().slice(0, 1000);
    if (!text) return { ok: false, error: "消息不能为空" };
    const conv = db.select().from(conversations).where(eq(conversations.id, conversationId)).get();
    if (!conv || (conv.userA !== userId && conv.userB !== userId)) return { ok: false, error: "会话不存在" };
    const otherId = conv.userA === userId ? conv.userB : conv.userA;
    const id = newId("m");
    const createdAt = new Date();
    db.insert(messages).values({ id, conversationId, senderId: userId, body: text, createdAt }).run();
    db.update(conversations).set({ updatedAt: createdAt }).where(eq(conversations.id, conversationId)).run();
    const message = { id, senderId: userId, body: text, createdAt: createdAt.getTime() };
    publish(`user:${otherId}`, { type: "dm", conversationId, message });
    publish(`user:${userId}`, { type: "dm", conversationId, message });
    return { ok: true, message };
  } catch (e) {
    return fail(e);
  }
}

export async function sendTyping(conversationId: string) {
  const userId = await getSessionUserId();
  if (!userId) return;
  const conv = db.select().from(conversations).where(eq(conversations.id, conversationId)).get();
  if (!conv) return;
  const otherId = conv.userA === userId ? conv.userB : conv.userA;
  publish(`user:${otherId}`, { type: "typing", conversationId, userId });
}

export async function markConversationRead(conversationId: string) {
  const userId = await requireUserId();
  db.update(messages)
    .set({ readAt: new Date() })
    .where(and(eq(messages.conversationId, conversationId), ne(messages.senderId, userId), isNull(messages.readAt)))
    .run();
}

export async function markNotificationsRead() {
  const userId = await requireUserId();
  db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.userId, userId), isNull(notifications.readAt))).run();
}

// ─── publishing ─────────────────────────────────────────────────────────────────────────

const publishSchema = z.object({
  title: z.string().trim().min(1).max(40),
  body: z.string().trim().min(1).max(2000),
  tags: z.array(z.string().trim().min(1).max(16)).max(8),
  cover: z.string().regex(/^\/(media|seed)\//),
  coverRatio: z.number().min(0.4).max(2.5),
  circleId: z.string().nullable(),
  aiAssisted: z.boolean(),
});

export async function publishPost(input: z.infer<typeof publishSchema>): Promise<Result<{ id: string; reached: number }>> {
  try {
    const userId = await requireUserId();
    const data = publishSchema.parse(input);
    const tags = [...new Set(data.tags.map(cleanTag).filter(Boolean))];
    const vec = await embedDocument(postEmbeddingText({ title: data.title, body: data.body, tags }));
    const id = newId("p");
    db.insert(posts)
      .values({
        id,
        authorId: userId,
        circleId: data.circleId,
        title: data.title,
        body: data.body,
        cover: data.cover,
        coverRatio: Math.round(data.coverRatio * 1000),
        tags,
        embedding: toBuffer(vec),
        aiAssisted: data.aiAssisted,
      })
      .run();
    const me = db.select().from(users).where(eq(users.id, userId)).get()!;
    // followers get a notification; anyone whose taste vector is close gets a live feed nudge
    const followerIds = db.select({ id: follows.followerId }).from(follows).where(eq(follows.followeeId, userId)).all().map((r) => r.id);
    for (const f of followerIds) {
      notify({ userId: f, actorId: userId, type: "post", postId: id, text: `${me.name} 发布了新笔记「${data.title}」`, href: `/post/${id}` });
    }
    const matches = matchingUsersForPost(vec, userId, 0.45);
    for (const m of matches) {
      publish(`user:${m.id}`, { type: "feed-new", postId: id, title: data.title, authorName: me.name, similarity: Number(m.sim.toFixed(2)) });
    }
    return { ok: true, id, reached: matches.length };
  } catch (e) {
    return fail(e);
  }
}

// ─── onboarding recommendations ─────────────────────────────────────────────────────────

export async function previewRecommendations(interests: string[], bio: string) {
  const userId = await requireUserId();
  const vec = await embedDocument(userEmbeddingText({ interests, bio }));
  const circleRows = db.select().from(circles).all();
  const circleRecs = circleRows
    .map((c) => {
      const overlap = c.tags.filter((t) => interests.includes(t));
      return {
        id: c.id,
        slug: c.slug,
        name: c.name,
        emoji: c.emoji,
        cover: c.cover,
        description: c.description,
        similarity: Number(cosine(vec, fromBuffer(c.embedding)).toFixed(2)),
        reason: overlap.length ? `你选了 ${overlap.map((t) => `#${t}`).join(" ")}` : "兴趣向量相近",
      };
    })
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 4);
  const people = db
    .select()
    .from(users)
    .where(and(ne(users.id, userId), eq(users.onboarded, true)))
    .all()
    .map((u) => {
      const sim = cosine(vec, fromBuffer(u.profileEmbedding));
      return {
        id: u.id,
        name: u.name,
        handle: u.handle,
        avatar: u.avatar,
        title: u.persona?.title ?? "",
        shared: u.interests.filter((i) => interests.includes(i)),
        percent: matchPercent(sim + 0.03 * u.interests.filter((i) => interests.includes(i)).length),
        sim,
      };
    })
    .sort((a, b) => b.percent - a.percent || b.sim - a.sim)
    .slice(0, 6)
    .map((p) => ({ id: p.id, handle: p.handle, name: p.name, avatar: p.avatar, title: p.title, shared: p.shared, percent: p.percent }));
  return { circles: circleRecs, people };
}

/** Suggest the best-fitting circle for a draft (embedding similarity). */
export async function suggestCircle(text: string) {
  await requireUserId();
  if (!text.trim()) return null;
  const vec = await embedDocument(text.slice(0, 1500));
  const best = db
    .select()
    .from(circles)
    .all()
    .map((c) => ({ id: c.id, name: c.name, emoji: c.emoji, slug: c.slug, similarity: Number(cosine(vec, fromBuffer(c.embedding)).toFixed(2)) }))
    .sort((a, b) => b.similarity - a.similarity);
  return best.slice(0, 3);
}
