import type {
  ArxivHit,
  ChatMessage,
  Conversation,
  Dashboard,
  GraphEdge,
  GraphNode,
  Health,
  ImportJob,
  Note,
  Paper,
  Review,
} from './types'

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, {
      ...init,
      headers: init.body instanceof FormData ? init.headers : { 'Content-Type': 'application/json', ...init.headers },
    })
  } catch {
    throw new ApiError('无法连接后端服务（localhost:4201），请确认 dev.sh 已启动', 0)
  }
  if (!res.ok) {
    let message = `请求失败（HTTP ${res.status}）`
    try {
      const body = await res.json()
      if (body?.error) message = body.error
    } catch {
      /* not json */
    }
    throw new ApiError(message, res.status)
  }
  const type = res.headers.get('content-type') ?? ''
  return (type.includes('application/json') ? res.json() : res.text()) as Promise<T>
}

const json = (body: unknown) => JSON.stringify(body)

export const api = {
  health: () => request<Health>('/api/health'),
  dashboard: () => request<Dashboard>('/api/dashboard'),

  papers: () => request<Paper[]>('/api/papers'),
  paper: (id: string) => request<Paper>(`/api/papers/${encodeURIComponent(id)}`),
  deletePaper: (id: string) => request<{ ok: boolean }>(`/api/papers/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  pdfUrl: (id: string) => `/api/papers/${encodeURIComponent(id)}/pdf`,

  searchArxiv: (q: string, max = 8) => request<ArxivHit[]>(`/api/arxiv/search?q=${encodeURIComponent(q)}&max=${max}`),
  importArxiv: (ref: string) => request<ImportJob>('/api/imports', { method: 'POST', body: json({ ref }) }),
  uploadPdf: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request<ImportJob>('/api/imports/upload', { method: 'POST', body: form })
  },
  jobs: () => request<ImportJob[]>('/api/imports'),
  bibtex: (ids: string[]) => request<string>(`/api/bibtex?ids=${encodeURIComponent(ids.join(','))}`),

  conversations: () => request<Conversation[]>('/api/conversations'),
  conversation: (id: string) =>
    request<{ conversation: Conversation; messages: ChatMessage[] }>(`/api/conversations/${encodeURIComponent(id)}`),
  deleteConversation: (id: string) =>
    request<{ ok: boolean }>(`/api/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  notes: () => request<Note[]>('/api/notes'),
  createNote: (body: { title: string; content: string; paperIds: string[] }) =>
    request<Note>('/api/notes', { method: 'POST', body: json(body) }),
  updateNote: (id: string, body: Partial<{ title: string; content: string; pinned: boolean; paperIds: string[] }>) =>
    request<Note>(`/api/notes/${encodeURIComponent(id)}`, { method: 'PUT', body: json(body) }),
  deleteNote: (id: string) => request<{ ok: boolean }>(`/api/notes/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  reviews: () => request<Review[]>('/api/reviews'),
  deleteReview: (id: string) => request<{ ok: boolean }>(`/api/reviews/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  graph: () => request<{ nodes: GraphNode[]; edges: GraphEdge[] }>('/api/graph'),

  reset: () => request<{ ok: boolean; papers: number }>('/api/admin/reset', { method: 'POST' }),
}
