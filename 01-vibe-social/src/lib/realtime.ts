import { EventEmitter } from "node:events";

/**
 * In-process pub/sub that backs the SSE endpoint (/api/stream). Channels:
 *   user:<id>    – notifications, DMs, typing, personalised feed nudges
 *   circle:<id>  – live discussion + AI host token stream + presence
 *   global       – live counters (likes / saves / comments)
 * A single Next.js server process is enough for the demo; swap for Redis pub/sub to scale out.
 */
export type RealtimeEvent =
  | { type: "notification"; notification: NotificationPayload; unread: number }
  | { type: "dm"; conversationId: string; message: DMPayload }
  | { type: "typing"; conversationId: string; userId: string }
  | { type: "post-stats"; postId: string; likeCount: number; saveCount: number; commentCount: number }
  | { type: "feed-new"; postId: string; title: string; authorName: string; similarity: number }
  | { type: "circle-message"; circleId: string; message: CircleMessagePayload }
  | { type: "circle-bot"; circleId: string; id: string; phase: "start" | "delta" | "done" | "error"; text: string }
  | { type: "circle-presence"; circleId: string; online: number };

export interface NotificationPayload {
  id: string;
  type: string;
  text: string;
  href: string | null;
  createdAt: number;
  actor: { id: string; name: string; avatar: string } | null;
}

export interface DMPayload {
  id: string;
  senderId: string;
  body: string;
  createdAt: number;
}

export interface CircleMessagePayload {
  id: string;
  body: string;
  createdAt: number;
  author: { id: string; handle: string; name: string; avatar: string } | null;
}

const g = globalThis as unknown as { __vibeBus?: EventEmitter; __vibePresence?: Map<string, number> };
const bus = g.__vibeBus ?? (g.__vibeBus = new EventEmitter());
bus.setMaxListeners(0);
const presence = g.__vibePresence ?? (g.__vibePresence = new Map());

export function publish(channel: string, event: RealtimeEvent) {
  bus.emit(channel, event);
}

export function subscribe(channel: string, fn: (e: RealtimeEvent) => void) {
  bus.on(channel, fn);
  return () => void bus.off(channel, fn);
}

export function joinPresence(circleId: string) {
  const n = (presence.get(circleId) ?? 0) + 1;
  presence.set(circleId, n);
  publish(`circle:${circleId}`, { type: "circle-presence", circleId, online: n });
  return () => {
    const m = Math.max(0, (presence.get(circleId) ?? 1) - 1);
    presence.set(circleId, m);
    publish(`circle:${circleId}`, { type: "circle-presence", circleId, online: m });
  };
}

export function presenceOf(circleId: string) {
  return presence.get(circleId) ?? 0;
}
