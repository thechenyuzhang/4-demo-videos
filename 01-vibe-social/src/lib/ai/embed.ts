import { embed, embedMany } from "ai";
import { normalize, type Vec } from "@/lib/vectors";
import { embeddingModel } from "./provider";

/** qwen3-embedding is instruction-aware on the query side. Documents are embedded as-is. */
const QUERY_INSTRUCTION =
  "Instruct: Given a user's interests or a search query, retrieve relevant community posts, people and interest circles\nQuery: ";

export async function embedDocuments(texts: string[]): Promise<Vec[]> {
  if (!texts.length) return [];
  const out: Vec[] = [];
  for (let i = 0; i < texts.length; i += 32) {
    const { embeddings } = await embedMany({ model: embeddingModel, values: texts.slice(i, i + 32), maxRetries: 1 });
    out.push(...embeddings.map((e) => normalize(e)));
  }
  return out;
}

export async function embedDocument(text: string): Promise<Vec> {
  const { embedding } = await embed({ model: embeddingModel, value: text, maxRetries: 1 });
  return normalize(embedding);
}

export async function embedQuery(text: string): Promise<Vec> {
  return embedDocument(QUERY_INSTRUCTION + text);
}

export function postEmbeddingText(p: { title: string; body: string; tags: string[] }): string {
  return `${p.title}\n${p.body}\n${p.tags.map((t) => `#${t}`).join(" ")}`;
}

export function userEmbeddingText(u: { interests: string[]; bio: string; title?: string | null }): string {
  return `兴趣：${u.interests.join("、")}。${u.title ? `${u.title}。` : ""}${u.bio}`;
}

export function circleEmbeddingText(c: { name: string; description: string; tags: string[] }): string {
  return `${c.name}：${c.description} 话题：${c.tags.join("、")}`;
}
