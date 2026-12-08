export interface Concept {
  key: string
  name: string
  nameZh: string | null
  weight: number
}

export interface Paper {
  id: string
  arxivId: string | null
  title: string
  shortName: string | null
  authors: string[]
  year: number | null
  published: string | null
  abstractText: string | null
  categories: string[]
  tags: string[]
  tldr: string | null
  source: 'arxiv' | 'upload'
  pdfFile: string | null
  pageCount: number
  chunkCount: number
  status: string
  hasSummary: boolean
  createdAt: string
  concepts: Concept[]
}

export interface ArxivHit {
  arxivId: string
  title: string
  authors: string[]
  year: number | null
  summary: string
  categories: string[]
  absUrl: string
  paperId: string
  inLibrary: boolean
}

export interface ImportStage {
  key: 'download' | 'parse' | 'chunk' | 'embed' | 'index'
  label: string
  status: 'pending' | 'active' | 'done' | 'error'
  detail: string | null
}

export interface ImportJob {
  id: string
  source: 'arxiv' | 'upload'
  input: string
  title: string | null
  status: 'running' | 'done' | 'error'
  paperId: string | null
  error: string | null
  progress: number
  stages: ImportStage[]
  startedAt: string
  finishedAt: string | null
}

export interface Citation {
  n: number
  chunkId: string | null
  paperId: string
  paperTitle: string
  shortName: string | null
  page: number
  text: string
  score: number
}

export type TraceStep =
  | { type: 'thought'; step: number; text: string; live?: boolean }
  | { type: 'answer'; step: number }
  | {
      type: 'tool'
      id: string
      step: number
      name: string
      label: string
      arguments: unknown
      ok?: boolean
      durationMs?: number
      summary?: string
      preview?: unknown
      output?: string
      progress?: string[]
      running?: boolean
      startedAt?: number
    }

export interface ChatMessage {
  id: string
  conversationId: string
  role: 'user' | 'assistant'
  content: string
  trace: TraceStep[] | null
  citations: Citation[] | null
  elapsedMs: number | null
  createdAt: string
}

export interface Conversation {
  id: string
  title: string
  createdAt: string
  updatedAt: string
  messageCount: number
}

export interface NotePaperRef {
  id: string
  title: string
  shortName: string | null
}

export interface Note {
  id: string
  title: string
  content: string
  origin: 'user' | 'agent'
  conversationId: string | null
  pinned: boolean
  createdAt: string
  updatedAt: string
  papers: NotePaperRef[]
}

export interface Review {
  id: string
  topic: string
  paperIds: string[]
  content: string
  citations: Citation[] | null
  createdAt: string
}

export interface Activity {
  id: number
  kind: 'import' | 'note' | 'chat' | 'review' | 'summary' | 'delete'
  title: string
  detail: string | null
  refId: string | null
  createdAt: string
}

export interface Dashboard {
  stats: {
    papers: number
    pages: number
    chunks: number
    concepts: number
    notes: number
    conversations: number
    reviews: number
  }
  recentPapers: Paper[]
  conversations: Conversation[]
  activity: Activity[]
  years: { year: number; count: number }[]
  ollama: boolean
  chatModel: string
  embedModel: string
}

export interface GraphNode {
  id: string
  type: 'paper' | 'concept'
  label: string
  sub: string
  size: number
  data: Record<string, unknown>
}

export interface GraphEdge {
  source: string
  target: string
  type: 'concept' | 'similar'
  weight: number
}

export interface Health {
  status: string
  ollama: boolean
  chatModel: string
  embedModel: string
  papers: number
  chunks: number
}
