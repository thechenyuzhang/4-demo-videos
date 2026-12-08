import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api } from '@/lib/api'
import { streamSse } from '@/lib/sse'
import type { ChatMessage, Citation, Conversation, TraceStep } from '@/lib/types'
import { useLibrary } from './library'
import { useNotes } from './notes'
import { useToast } from './toast'

export type Phase = 'idle' | 'thinking' | 'tool' | 'answering' | 'done' | 'error'

export interface UiMessage extends ChatMessage {
  trace: TraceStep[]
  citations: Citation[]
  phase?: Phase
  draftStep?: number
  draft?: string
  startedAt?: number
}

const THOUGHT_RE = /^\s*(Thought|思考|思路)\s*[:：]\s*/i

export const useChat = defineStore('chat', () => {
  const conversations = ref<Conversation[]>([])
  const currentId = ref<string | null>(null)
  const messages = ref<UiMessage[]>([])
  const loadingConversation = ref(false)
  const streaming = ref(false)
  const selectedMessageId = ref<string | null>(null)
  let controller: AbortController | null = null

  const selectedMessage = computed(() => {
    const assistants = messages.value.filter((m) => m.role === 'assistant')
    return assistants.find((m) => m.id === selectedMessageId.value) ?? assistants[assistants.length - 1] ?? null
  })

  async function loadConversations() {
    try {
      conversations.value = await api.conversations()
    } catch (e) {
      useToast().error('对话列表加载失败', (e as Error).message)
    }
  }

  async function open(id: string | null) {
    if (streaming.value) return
    currentId.value = id
    selectedMessageId.value = null
    if (!id) {
      messages.value = []
      return
    }
    loadingConversation.value = true
    try {
      const detail = await api.conversation(id)
      messages.value = detail.messages.map((m) => ({
        ...m,
        trace: m.trace ?? [],
        citations: m.citations ?? [],
        phase: 'done' as Phase,
      }))
    } catch (e) {
      useToast().error('对话加载失败', (e as Error).message)
      messages.value = []
      currentId.value = null
    } finally {
      loadingConversation.value = false
    }
  }

  async function remove(id: string) {
    await api.deleteConversation(id)
    conversations.value = conversations.value.filter((c) => c.id !== id)
    if (currentId.value === id) await open(null)
  }

  async function send(text: string, onConversation?: (id: string) => void) {
    const question = text.trim()
    if (!question || streaming.value) return
    const now = new Date().toISOString()
    messages.value.push({
      id: `local-u-${Date.now()}`,
      conversationId: currentId.value ?? '',
      role: 'user',
      content: question,
      trace: [],
      citations: [],
      elapsedMs: null,
      createdAt: now,
    })
    messages.value.push({
      id: `local-a-${Date.now()}`,
      conversationId: currentId.value ?? '',
      role: 'assistant',
      content: '',
      trace: [],
      citations: [],
      elapsedMs: null,
      createdAt: now,
      phase: 'thinking',
      draft: '',
      draftStep: 0,
      startedAt: Date.now(),
    })
    // Work on the reactive proxy so every mutation re-renders.
    const msg = messages.value[messages.value.length - 1]
    selectedMessageId.value = msg.id
    streaming.value = true
    controller = new AbortController()
    const toast = useToast()

    const liveThought = (step: number) =>
      msg.trace.find((t): t is Extract<TraceStep, { type: 'thought' }> => t.type === 'thought' && t.step === step)

    try {
      await streamSse(
        '/api/agent/chat',
        {
          conversation: (d: { id: string; title: string }) => {
            const isNew = currentId.value !== d.id
            currentId.value = d.id
            msg.conversationId = d.id
            if (isNew) {
              conversations.value.unshift({
                id: d.id,
                title: d.title,
                createdAt: now,
                updatedAt: now,
                messageCount: 0,
              })
              onConversation?.(d.id)
            }
          },
          thinking: (d: { step: number; status: 'start' | 'done' | 'answer'; text?: string }) => {
            if (d.status === 'start') {
              msg.phase = 'thinking'
            } else if (d.status === 'done') {
              const existing = liveThought(d.step)
              if (existing) {
                existing.text = d.text ?? ''
                existing.live = false
              } else {
                msg.trace.push({ type: 'thought', step: d.step, text: d.text ?? '' })
              }
              msg.content = ''
              msg.phase = 'tool'
            } else {
              msg.phase = 'answering'
              const existing = liveThought(d.step)
              if (existing?.live) msg.trace.splice(msg.trace.indexOf(existing), 1)
              msg.trace.push({ type: 'answer', step: d.step })
            }
          },
          token: (d: { step: number; text: string }) => {
            if (msg.draftStep !== d.step) {
              msg.draftStep = d.step
              msg.draft = ''
            }
            msg.draft = (msg.draft ?? '') + d.text
            if (THOUGHT_RE.test(msg.draft)) {
              const text = msg.draft.replace(THOUGHT_RE, '').trim()
              const existing = liveThought(d.step)
              if (existing) existing.text = text
              else msg.trace.push({ type: 'thought', step: d.step, text, live: true })
              msg.phase = 'thinking'
            } else {
              msg.content = msg.draft
              if (msg.draft.trim().length > 0) msg.phase = 'answering'
            }
          },
          tool_call: (d: { id: string; step: number; name: string; label: string; arguments: unknown }) => {
            msg.trace.push({ type: 'tool', ...d, running: true, startedAt: Date.now(), progress: [] })
            msg.phase = 'tool'
          },
          tool_progress: (d: { id: string; text: string }) => {
            const step = msg.trace.find((t) => t.type === 'tool' && t.id === d.id)
            if (step && step.type === 'tool') step.progress = [...(step.progress ?? []), d.text]
          },
          tool_result: (d: {
            id: string
            ok: boolean
            durationMs: number
            summary: string
            preview: unknown
            output: string
          }) => {
            const step = msg.trace.find((t) => t.type === 'tool' && t.id === d.id)
            if (step && step.type === 'tool') Object.assign(step, d, { running: false })
          },
          citation: (c: Citation) => {
            if (!msg.citations.some((x) => x.n === c.n)) msg.citations.push(c)
          },
          note: (d: { id: string; title: string }) => {
            void useNotes().load(true)
            toast.success('助理保存了一篇笔记', `《${d.title}》已写入研究笔记`)
          },
          paper: (d: { id: string; title: string }) => {
            void useLibrary().load(true)
            toast.success('新论文已入库', d.title)
          },
          done: (d: { messageId: string; answer: string; elapsedMs: number }) => {
            msg.content = d.answer
            msg.elapsedMs = d.elapsedMs
            msg.phase = 'done'
            msg.id = d.messageId
            selectedMessageId.value = d.messageId
            const conv = conversations.value.find((c) => c.id === currentId.value)
            if (conv) {
              conv.updatedAt = new Date().toISOString()
              conv.messageCount += 2
            }
          },
          error: (d: { message: string }) => {
            msg.phase = 'error'
            msg.content = msg.content || `> ${d.message}`
            toast.error('研究助理出错了', d.message)
          },
        },
        { body: { conversationId: currentId.value, message: question }, signal: controller.signal },
      )
    } catch (e) {
      msg.phase = 'error'
      msg.content = msg.content || `> ${(e as Error).message}`
      toast.error('请求失败', (e as Error).message)
    } finally {
      if (msg.phase !== 'done' && msg.phase !== 'error') msg.phase = 'done'
      streaming.value = false
      controller = null
      msg.trace.forEach((t) => {
        if (t.type === 'tool' && t.running) t.running = false
        if (t.type === 'thought') t.live = false
      })
    }
  }

  function stop() {
    controller?.abort()
  }

  return {
    conversations,
    currentId,
    messages,
    loadingConversation,
    streaming,
    selectedMessageId,
    selectedMessage,
    loadConversations,
    open,
    remove,
    send,
    stop,
  }
})
