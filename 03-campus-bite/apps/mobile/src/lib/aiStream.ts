import { fetch as expoFetch } from 'expo/fetch';
import { Platform } from 'react-native';

import { getAuthToken } from './api';
import { API_URL } from './config';

export interface ChatMessage { role: 'user' | 'assistant'; content: string; dish_ids?: number[] }
export type AIEvent = { type: string; [k: string]: unknown };

/**
 * POST /api/v1/ai/chat and invoke onEvent for every NDJSON line as it streams in.
 * Uses expo/fetch on native (streaming bodies) and the browser fetch on web.
 */
export async function streamChat(messages: ChatMessage[], onEvent: (ev: AIEvent) => void, signal: AbortSignal) {
  const doFetch = (Platform.OS === 'web' ? globalThis.fetch : expoFetch) as typeof globalThis.fetch;
  const res = await doFetch(`${API_URL}/api/v1/ai/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getAuthToken() ?? ''}` },
    body: JSON.stringify({ messages }),
    signal,
  });
  if (!res.ok) {
    let msg = `AI 服务暂时不可用（${res.status}）`;
    try {
      msg = ((await res.json()) as { error?: string }).error || msg;
    } catch {
      // keep default
    }
    throw new Error(msg);
  }
  if (!res.body) throw new Error('当前环境不支持流式响应');
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line) {
        try {
          onEvent(JSON.parse(line) as AIEvent);
        } catch {
          // skip partial / malformed line
        }
      }
    }
  }
  if (buf.trim()) {
    try {
      onEvent(JSON.parse(buf) as AIEvent);
    } catch {
      // ignore
    }
  }
}
