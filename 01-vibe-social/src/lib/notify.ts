import "server-only";
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { NotificationType } from "@/db/schema";
import { publish } from "@/lib/realtime";
import { unreadNotificationCount } from "@/lib/queries";

export function newId(prefix: string) {
  return `${prefix}_${crypto.randomBytes(6).toString("base64url")}`;
}

/** Persist a notification and push it to the recipient's live stream. No self-notifications. */
export function notify(opts: {
  userId: string;
  actorId: string | null;
  type: NotificationType;
  text: string;
  href?: string | null;
  postId?: string | null;
}) {
  if (opts.actorId && opts.actorId === opts.userId) return;
  const id = newId("n");
  const createdAt = new Date();
  db.insert(schema.notifications)
    .values({ id, userId: opts.userId, actorId: opts.actorId, type: opts.type, text: opts.text, href: opts.href ?? null, postId: opts.postId ?? null, createdAt })
    .run();
  const actor = opts.actorId ? db.select().from(schema.users).where(eq(schema.users.id, opts.actorId)).get() : null;
  publish(`user:${opts.userId}`, {
    type: "notification",
    unread: unreadNotificationCount(opts.userId),
    notification: {
      id,
      type: opts.type,
      text: opts.text,
      href: opts.href ?? null,
      createdAt: createdAt.getTime(),
      actor: actor ? { id: actor.id, name: actor.name, avatar: actor.avatar } : null,
    },
  });
}

export function publishPostStats(postId: string) {
  const p = db
    .select({ likeCount: schema.posts.likeCount, saveCount: schema.posts.saveCount, commentCount: schema.posts.commentCount })
    .from(schema.posts)
    .where(eq(schema.posts.id, postId))
    .get();
  if (p) publish("global", { type: "post-stats", postId, ...p });
  return p;
}
