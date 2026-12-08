import { getSessionUserId } from "@/lib/session";
import { joinPresence, subscribe, type RealtimeEvent } from "@/lib/realtime";

export const dynamic = "force-dynamic";

/** Server-Sent Events: one long-lived stream per tab. `?circle=<id>` also joins a circle room. */
export async function GET(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return new Response("unauthorized", { status: 401 });
  const params = new URL(req.url).searchParams;
  const circleId = params.get("circle");
  // scope=circle → a room-only stream (the tab's main stream already carries user + global events)
  const roomOnly = params.get("scope") === "circle";
  const encoder = new TextEncoder();
  const cleanups: (() => void)[] = [];

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (e: RealtimeEvent | { type: "ready" | "ping" }) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(e)}\n\n`));
        } catch {
          /* stream already closed */
        }
      };
      if (!roomOnly) cleanups.push(subscribe(`user:${userId}`, send), subscribe("global", send));
      if (circleId) {
        cleanups.push(subscribe(`circle:${circleId}`, send));
        cleanups.push(joinPresence(circleId));
      }
      const ping = setInterval(() => send({ type: "ping" }), 15_000);
      cleanups.push(() => clearInterval(ping));
      send({ type: "ready" });
      req.signal.addEventListener("abort", () => {
        cleanups.splice(0).forEach((fn) => fn());
        try {
          controller.close();
        } catch {}
      });
    },
    cancel() {
      cleanups.splice(0).forEach((fn) => fn());
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}
