export interface SseHandlers {
  [event: string]: ((data: any) => void) | undefined
}

/**
 * Minimal Server-Sent-Events client over fetch (EventSource cannot POST).
 * Resolves when the stream ends; rejects on network / HTTP errors.
 */
export async function streamSse(
  url: string,
  handlers: SseHandlers,
  init: { method?: 'GET' | 'POST'; body?: unknown; signal?: AbortSignal } = {},
): Promise<void> {
  let res: Response
  try {
    res = await fetch(url, {
      method: init.method ?? 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: init.signal,
    })
  } catch (e) {
    if ((e as Error).name === 'AbortError') return
    throw new Error('无法连接后端服务，请确认 dev.sh 已启动')
  }
  if (!res.ok || !res.body) {
    let message = `请求失败（HTTP ${res.status}）`
    try {
      const body = await res.json()
      if (body?.error) message = body.error
    } catch {
      /* ignore */
    }
    throw new Error(message)
  }
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let event = 'message'
  let data: string[] = []
  const dispatch = () => {
    if (data.length) {
      const raw = data.join('\n')
      let parsed: unknown = raw
      try {
        parsed = JSON.parse(raw)
      } catch {
        /* plain text */
      }
      handlers[event]?.(parsed)
    }
    event = 'message'
    data = []
  }
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let idx: number
      while ((idx = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, idx).replace(/\r$/, '')
        buffer = buffer.slice(idx + 1)
        if (line === '') dispatch()
        else if (line.startsWith('event:')) event = line.slice(6).trim()
        else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''))
      }
    }
    dispatch()
  } catch (e) {
    if ((e as Error).name !== 'AbortError') throw e
  }
}
