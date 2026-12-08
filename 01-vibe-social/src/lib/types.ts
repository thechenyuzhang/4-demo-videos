/** Serializable view models shared by server and client components. */
import type { Why } from "./recommender-types";
export type { Why, WhyKind } from "./recommender-types";

export interface UserLite {
  id: string;
  handle: string;
  name: string;
  avatar: string;
}

export interface CircleLite {
  id: string;
  slug: string;
  name: string;
  emoji: string;
}

export interface PostCardData {
  id: string;
  title: string;
  cover: string;
  coverRatio: number;
  tags: string[];
  likeCount: number;
  saveCount: number;
  commentCount: number;
  createdAt: number;
  author: UserLite;
  circle: CircleLite | null;
  liked: boolean;
  saved: boolean;
  aiAssisted: boolean;
  why?: Why;
}

export interface CommentData {
  id: string;
  body: string;
  createdAt: number;
  author: UserLite;
  replies: CommentData[];
}

export interface PostDetailData extends PostCardData {
  body: string;
  viewCount: number;
  comments: CommentData[];
  followingAuthor: boolean;
}

export interface CircleCardData extends CircleLite {
  description: string;
  cover: string;
  tags: string[];
  hostName: string;
  hostEmoji: string;
  memberCount: number;
  postCount: number;
  joined: boolean;
  members: UserLite[];
  similarity?: number;
}

export interface CircleMessageData {
  id: string;
  body: string;
  createdAt: number;
  author: UserLite | null;
}

export interface MatchData {
  user: UserLite & { bio: string; city: string; interests: string[]; title: string | null };
  score: number;
  percent: number;
  shared: string[];
  following: boolean;
}

export interface NotificationData {
  id: string;
  type: string;
  text: string;
  href: string | null;
  createdAt: number;
  read: boolean;
  actor: { id: string; name: string; avatar: string } | null;
}

export interface ConversationSummary {
  id: string;
  other: UserLite;
  lastMessage: { body: string; senderId: string; createdAt: number } | null;
  unread: number;
  updatedAt: number;
}

export interface DMMessageData {
  id: string;
  senderId: string;
  body: string;
  createdAt: number;
}
