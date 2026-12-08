/** Hand-written, deterministic seed content. Everything user-facing is 简体中文. */

export type CoverAspect = "2:3" | "1:1" | "3:2";

export interface SeedUser {
  /** Stable id, e.g. "u_ajie". */
  id: string;
  /** URL handle, lowercase ascii, e.g. "ajie". */
  handle: string;
  /** Display name (Chinese nickname), e.g. "山野阿杰". */
  name: string;
  city: string;
  /** 2-3 sentence self intro, first person, natural 小红书 tone, may include 1-2 emoji. */
  bio: string;
  /** 3-6 names from INTEREST_NAMES (src/lib/interests.ts). Order = strength. */
  interests: string[];
  /** 人格称号 shown on the 兴趣 DNA card, e.g. "城市光影捕手". */
  title: string;
  /** 3-4 short vibe keywords, e.g. ["慢热", "日落控", "说走就走"]. */
  vibe: string[];
  /** English prompt for the AI avatar (stylised, no text), e.g. "3d cartoon avatar of a young woman with short hair holding a film camera, pastel background". */
  avatarPrompt: string;
}

export interface SeedCircle {
  slug: string;
  name: string;
  emoji: string;
  /** 1-2 sentence description. */
  description: string;
  /** Canonical interest names this circle is about (1-3). */
  tags: string[];
  /** AI 圈主 bot display name. */
  hostName: string;
  hostEmoji: string;
  /** System-prompt persona for the AI host (Chinese, 2-4 sentences: personality, speaking style, expertise). */
  hostPersona: string;
  /** English prompt for the circle cover image (wide). */
  coverPrompt: string;
}

export interface SeedComment {
  /** SeedUser id. */
  author: string;
  body: string;
  replies?: { author: string; body: string }[];
}

export interface SeedPost {
  /** Stable id, e.g. "p01". */
  id: string;
  /** SeedUser id. */
  author: string;
  /** SeedCircle slug, optional. */
  circle?: string;
  /** 小红书-style title, ≤ 22 chars, may contain 1 emoji. */
  title: string;
  /** 80-220 chars, short paragraphs separated by \n, concrete details (places, prices, gear, tips), 0-3 emoji. */
  body: string;
  /** 2-4 tags without '#'. The first 1-2 MUST be canonical interest names; the rest free topical tags. */
  tags: string[];
  /** English image prompt for the cover (photographic or illustrative, matching the post, no text/letters). */
  coverPrompt: string;
  aspect: CoverAspect;
  /** How long ago it was posted, in hours (1..400). */
  hoursAgo: number;
  /** 0-5 comments, natural and specific to the post. */
  comments: SeedComment[];
}

export interface SeedCircleMessage {
  circle: string;
  /** SeedUser id, or "host" for the circle's AI host. */
  author: string;
  body: string;
  minutesAgo: number;
}

export interface SeedConversation {
  a: string;
  b: string;
  messages: { from: string; body: string; minutesAgo: number }[];
}
