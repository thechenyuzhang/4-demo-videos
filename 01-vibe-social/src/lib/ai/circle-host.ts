import "server-only";
import { streamText } from "ai";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { publish } from "@/lib/realtime";
import { getCircleMessages } from "@/lib/queries";
import { newId } from "@/lib/notify";
import { assertOllama, chatModel } from "./provider";

/** Should the AI host answer this message? (@-mention, its name, or a question) */
export function addressesHost(body: string, hostName: string) {
  return /@圈主|@AI|圈主/.test(body) || body.includes(hostName) || /[?？]\s*$/.test(body.trim());
}

const running = new Set<string>();

/**
 * The circle's AI host answers in character. Tokens are broadcast to everyone in the circle room
 * over SSE (start → delta… → done) and the final answer is persisted as a circle message.
 */
export async function runCircleHost(circleId: string, askerName: string) {
  if (running.has(circleId)) return;
  running.add(circleId);
  const id = newId("cm");
  try {
    const circle = db.select().from(schema.circles).where(eq(schema.circles.id, circleId)).get();
    if (!circle) return;
    publish(`circle:${circleId}`, { type: "circle-bot", circleId, id, phase: "start", text: "" });
    await assertOllama();
    const history = getCircleMessages(circleId, 12)
      .map((m) => `${m.author ? m.author.name : `${circle.hostName}（你）`}：${m.body}`)
      .join("\n");
    const result = streamText({
      model: chatModel,
      instructions: `${circle.hostPersona}\n你在「${circle.name}」圈的群聊里，用简体中文回复，像真人聊天一样自然，保持人设口吻。回答要具体有用，控制在 120 字以内，可以分 2-3 行，最多 2 个 emoji。不要使用 Markdown 标题或列表符号。`,
      prompt: `最近的群聊记录：\n${history}\n\n请以圈主身份回复 ${askerName} 的最新消息。`,
      maxOutputTokens: 260,
      temperature: 0.8,
    });
    let text = "";
    let last = 0;
    for await (const delta of result.textStream) {
      text += delta;
      if (Date.now() - last > 60) {
        last = Date.now();
        publish(`circle:${circleId}`, { type: "circle-bot", circleId, id, phase: "delta", text });
      }
    }
    text = text.trim();
    const createdAt = new Date();
    db.insert(schema.circleMessages).values({ id, circleId, authorId: null, body: text, createdAt }).run();
    publish(`circle:${circleId}`, { type: "circle-bot", circleId, id, phase: "done", text });
  } catch (err) {
    console.error("[circle-host]", err);
    publish(`circle:${circleId}`, { type: "circle-bot", circleId, id, phase: "error", text: "圈主暂时离线了（本地 AI 服务未响应）" });
  } finally {
    running.delete(circleId);
  }
}
