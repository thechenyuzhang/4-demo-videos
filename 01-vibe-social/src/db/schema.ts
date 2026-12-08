import { sql } from "drizzle-orm";
import {
  blob,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`);

/** Float32 vectors are stored as raw little-endian BLOBs (1024 dims for qwen3-embedding:0.6b). */
const vector = (name: string) => blob(name, { mode: "buffer" });

export interface PersonaCard {
  nickname: string;
  title: string;
  bio: string;
  keywords: string[];
  emoji: string;
}

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  handle: text("handle").notNull().unique(),
  name: text("name").notNull(),
  avatar: text("avatar").notNull(),
  bio: text("bio").notNull().default(""),
  city: text("city").notNull().default(""),
  interests: text("interests", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
  persona: text("persona", { mode: "json" }).$type<PersonaCard | null>(),
  /** Static interest-profile embedding (from interests + bio). */
  profileEmbedding: vector("profile_embedding"),
  /** Dynamic taste vector: profile blended with liked / saved posts. Updated on every like & save. */
  tasteEmbedding: vector("taste_embedding"),
  onboarded: integer("onboarded", { mode: "boolean" }).notNull().default(false),
  isSeed: integer("is_seed", { mode: "boolean" }).notNull().default(false),
  createdAt: createdAt(),
});

export const circles = sqliteTable("circles", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  emoji: text("emoji").notNull(),
  description: text("description").notNull(),
  cover: text("cover").notNull(),
  tags: text("tags", { mode: "json" }).$type<string[]>().notNull(),
  hostName: text("host_name").notNull(),
  hostEmoji: text("host_emoji").notNull(),
  hostPersona: text("host_persona").notNull(),
  embedding: vector("embedding"),
  createdAt: createdAt(),
});

export const circleMembers = sqliteTable(
  "circle_members",
  {
    circleId: text("circle_id").notNull().references(() => circles.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.circleId, t.userId] }), index("cm_user_idx").on(t.userId)],
);

export const posts = sqliteTable(
  "posts",
  {
    id: text("id").primaryKey(),
    authorId: text("author_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    circleId: text("circle_id").references(() => circles.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    body: text("body").notNull(),
    cover: text("cover").notNull(),
    /** width / height of the cover, used by the masonry layout before images load. */
    coverRatio: integer("cover_ratio_x1000").notNull().default(1000),
    tags: text("tags", { mode: "json" }).$type<string[]>().notNull(),
    embedding: vector("embedding"),
    likeCount: integer("like_count").notNull().default(0),
    saveCount: integer("save_count").notNull().default(0),
    commentCount: integer("comment_count").notNull().default(0),
    viewCount: integer("view_count").notNull().default(0),
    aiAssisted: integer("ai_assisted", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("posts_author_idx").on(t.authorId), index("posts_circle_idx").on(t.circleId)],
);

export const likes = sqliteTable(
  "likes",
  {
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    postId: text("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.postId] }), index("likes_post_idx").on(t.postId)],
);

export const saves = sqliteTable(
  "saves",
  {
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    postId: text("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.postId] }), index("saves_post_idx").on(t.postId)],
);

export const comments = sqliteTable(
  "comments",
  {
    id: text("id").primaryKey(),
    postId: text("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
    authorId: text("author_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    parentId: text("parent_id"),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("comments_post_idx").on(t.postId)],
);

export const follows = sqliteTable(
  "follows",
  {
    followerId: text("follower_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    followeeId: text("followee_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.followerId, t.followeeId] }),
    index("follows_followee_idx").on(t.followeeId),
  ],
);

export const circleMessages = sqliteTable(
  "circle_messages",
  {
    id: text("id").primaryKey(),
    circleId: text("circle_id").notNull().references(() => circles.id, { onDelete: "cascade" }),
    /** null when the message is from the circle's AI host. */
    authorId: text("author_id").references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("cmsg_circle_idx").on(t.circleId, t.createdAt)],
);

export const conversations = sqliteTable(
  "conversations",
  {
    id: text("id").primaryKey(),
    /** Lexicographically smaller user id. */
    userA: text("user_a").notNull().references(() => users.id, { onDelete: "cascade" }),
    userB: text("user_b").notNull().references(() => users.id, { onDelete: "cascade" }),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("conv_a_idx").on(t.userA), index("conv_b_idx").on(t.userB)],
);

export const messages = sqliteTable(
  "messages",
  {
    id: text("id").primaryKey(),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    senderId: text("sender_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    readAt: integer("read_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [index("msg_conv_idx").on(t.conversationId, t.createdAt)],
);

export type NotificationType = "like" | "save" | "comment" | "follow" | "message" | "join" | "post";

export const notifications = sqliteTable(
  "notifications",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    actorId: text("actor_id").references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<NotificationType>().notNull(),
    postId: text("post_id").references(() => posts.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    href: text("href"),
    readAt: integer("read_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [index("notif_user_idx").on(t.userId, t.createdAt)],
);

export type User = typeof users.$inferSelect;
export type Circle = typeof circles.$inferSelect;
export type Post = typeof posts.$inferSelect;
export type Comment = typeof comments.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
