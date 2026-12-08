<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { BookCopy, Check, Download, NotebookPen, ScrollText, Sparkles, Trash } from '@lucide/vue'
import PageHeader from '@/components/PageHeader.vue'
import AgentTrace from '@/components/AgentTrace.vue'
import MarkdownView from '@/components/MarkdownView.vue'
import CitationPopover from '@/components/CitationPopover.vue'
import { useLibrary } from '@/stores/library'
import { useNotes } from '@/stores/notes'
import { useToast } from '@/stores/toast'
import type { Phase } from '@/stores/chat'
import { api } from '@/lib/api'
import { streamSse } from '@/lib/sse'
import type { Citation, Review, TraceStep } from '@/lib/types'
import { authorsShort, download, seconds, timeAgo } from '@/lib/format'

const library = useLibrary()
const notes = useNotes()
const toast = useToast()
const router = useRouter()

const TOPICS = ['大语言模型的推理与工具使用', '检索增强与参数高效微调', 'Transformer 在视觉与生成模型中的扩展']
const picked = ref<string[]>(['ax-2210.03629', 'ax-2201.11903', 'ax-2302.04761', 'ax-2005.11401'])
const topic = ref(TOPICS[0])
const history = ref<Review[]>([])
const content = ref('')
const citations = ref<Citation[]>([])
const trace = ref<TraceStep[]>([])
const phase = ref<Phase>('idle')
const startedAt = ref<number>(0)
const elapsed = ref<number | null>(null)
const currentId = ref<string | null>(null)
const hover = ref<{ c: Citation; el: HTMLElement } | null>(null)
let ctl: AbortController | null = null

const busy = computed(() => phase.value !== 'idle' && phase.value !== 'done' && phase.value !== 'error')
const refPapers = computed(() =>
  [...citations.value].sort((a, b) => a.n - b.n).map((c) => ({ c, p: library.byId.get(c.paperId) })),
)

onMounted(async () => {
  try {
    history.value = await api.reviews()
  } catch {
    /* banner shows backend state */
  }
  // keep only seeded ids that actually exist
  if (library.loaded) picked.value = picked.value.filter((id) => library.byId.has(id))
})

function toggle(id: string) {
  picked.value = picked.value.includes(id) ? picked.value.filter((x) => x !== id) : [...picked.value, id]
}

async function generate() {
  if (!library.loaded) await library.load()
  const ids = picked.value.filter((id) => library.byId.has(id))
  if (ids.length < 2) {
    toast.error('请至少选择 2 篇论文')
    return
  }
  ctl?.abort()
  ctl = new AbortController()
  content.value = ''
  citations.value = []
  trace.value = []
  currentId.value = null
  elapsed.value = null
  phase.value = 'thinking'
  startedAt.value = Date.now()
  try {
    await streamSse(
      '/api/reviews',
      {
        thinking: (d: { step: number; text: string }) => {
          trace.value.push({ type: 'thought', step: d.step, text: d.text })
          if (d.step >= 3) {
            trace.value.push({ type: 'answer', step: d.step })
            phase.value = 'answering'
          }
        },
        tool_call: (d: { id: string; step: number; name: string; label: string; arguments: unknown }) => {
          trace.value.push({ type: 'tool', ...d, running: true, startedAt: Date.now() })
          phase.value = 'tool'
        },
        tool_result: (d: { id: string; ok: boolean; durationMs: number; summary: string }) => {
          const t = trace.value.find((x) => x.type === 'tool' && x.id === d.id)
          if (t && t.type === 'tool') Object.assign(t, d, { running: false })
        },
        citation: (c: Citation) => citations.value.push(c),
        token: (d: { text: string }) => {
          phase.value = 'answering'
          content.value += d.text
        },
        done: (d: { id: string; elapsedMs: number }) => {
          currentId.value = d.id
          elapsed.value = d.elapsedMs
          phase.value = 'done'
        },
        error: (d: { message: string }) => {
          phase.value = 'error'
          toast.error('综述生成失败', d.message)
        },
      },
      { body: { topic: topic.value, paperIds: ids }, signal: ctl.signal },
    )
  } catch (e) {
    phase.value = 'error'
    toast.error('综述生成失败', (e as Error).message)
  }
  if (busy.value) phase.value = 'done'
  try {
    history.value = await api.reviews()
  } catch {
    /* ignore */
  }
}

function openReview(r: Review) {
  if (busy.value) return
  currentId.value = r.id
  topic.value = r.topic
  picked.value = [...r.paperIds]
  content.value = r.content
  citations.value = r.citations ?? []
  trace.value = []
  elapsed.value = null
  phase.value = 'done'
}

async function removeReview(r: Review) {
  await api.deleteReview(r.id)
  history.value = history.value.filter((x) => x.id !== r.id)
  if (currentId.value === r.id) {
    content.value = ''
    citations.value = []
    phase.value = 'idle'
    currentId.value = null
  }
}

function referenceLines(): string[] {
  return refPapers.value.map(({ c, p }) => {
    const authors = p ? authorsShort(p.authors, 3) : ''
    const where = p?.arxivId ? `arXiv:${p.arxivId}` : 'PDF'
    return `[${c.n}] ${authors}. ${c.paperTitle}. ${where}, ${p?.year ?? ''}.`
  })
}

function markdownExport() {
  return `${content.value.trim()}\n\n## 参考文献\n\n${referenceLines().join('\n\n')}\n`
}

function exportMd() {
  download(`related-work-${Date.now()}.md`, markdownExport(), 'text/markdown;charset=utf-8')
  toast.success('已导出 Markdown')
}

async function exportBib() {
  try {
    const bib = await api.bibtex(refPapers.value.map(({ c }) => c.paperId))
    download(`related-work-${Date.now()}.bib`, bib, 'application/x-bibtex;charset=utf-8')
    toast.success('已导出 BibTeX', `${refPapers.value.length} 条引用`)
  } catch (e) {
    toast.error('BibTeX 导出失败', (e as Error).message)
  }
}

async function saveNote() {
  const title = content.value.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? `综述：${topic.value}`
  const note = await notes.create(title, markdownExport(), refPapers.value.map(({ c }) => c.paperId))
  toast.success('综述已保存到研究笔记', note.title)
}

function citeEnter(n: number, el: HTMLElement) {
  const c = citations.value.find((x) => x.n === n)
  if (c) hover.value = { c, el }
}
function citeClick(n: number) {
  const c = citations.value.find((x) => x.n === n)
  hover.value = null
  if (c) void router.push({ path: `/reader/${c.paperId}`, query: { page: String(c.page), chunk: c.chunkId ?? undefined } })
}
</script>

<template>
  <div class="mx-auto max-w-[1360px] px-10 pb-16 pt-9">
    <PageHeader kicker="Literature Review · 综述生成" title="一键撰写 Related Work" subtitle="选择论文与主题，助理会逐篇检索证据，再按技术路线组织成带引用的中文综述，可导出 Markdown 与 BibTeX。" />

    <div class="mt-7 grid grid-cols-12 gap-8">
      <!-- controls -->
      <aside class="col-span-12 space-y-5 lg:col-span-4">
        <div class="paper-card p-5">
          <div class="flex items-center justify-between">
            <span class="label-caps">① 选择论文</span>
            <span class="font-mono text-[11px] text-ink-3">{{ picked.length }} / {{ library.papers.length }}</span>
          </div>
          <ul class="mt-3 space-y-1">
            <li v-for="p in library.papers" :key="p.id">
              <button
                class="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors"
                :class="picked.includes(p.id) ? 'bg-viridian-soft/60' : 'hover:bg-paper-2'"
                data-demo="review-paper"
                :data-paper-id="p.id"
                @click="toggle(p.id)"
              >
                <span
                  class="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors"
                  :class="picked.includes(p.id) ? 'border-viridian bg-viridian text-paper' : 'border-rule bg-card'"
                >
                  <Check v-if="picked.includes(p.id)" :size="12" :stroke-width="3" />
                </span>
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5">
                    <span class="text-[13px] font-semibold text-ink">{{ p.shortName }}</span>
                    <span class="font-mono text-[10px] text-ink-4">{{ p.year }}</span>
                  </div>
                  <div class="truncate font-display text-[12.5px] text-ink-3">{{ p.title }}</div>
                </div>
              </button>
            </li>
          </ul>
        </div>

        <div class="paper-card p-5">
          <span class="label-caps">② 综述主题</span>
          <input v-model="topic" class="field mt-3" placeholder="例如：大语言模型的推理与工具使用" data-demo="review-topic" />
          <div class="mt-2.5 flex flex-wrap gap-1.5">
            <button v-for="t in TOPICS" :key="t" class="chip hover:text-ink" :class="topic === t ? 'chip-viridian' : ''" @click="topic = t">{{ t }}</button>
          </div>
          <button class="btn btn-primary mt-5 w-full justify-center !py-2.5" :disabled="busy || picked.length < 2" data-demo="review-generate" @click="generate">
            <Sparkles :size="15" />{{ busy ? '正在撰写…' : '生成综述' }}
          </button>
        </div>

        <div v-if="history.length" class="paper-card p-5">
          <span class="label-caps">历史综述</span>
          <ul class="mt-3 space-y-1">
            <li v-for="r in history" :key="r.id" class="group flex items-center gap-2">
              <button class="min-w-0 flex-1 rounded-lg px-2.5 py-2 text-left hover:bg-paper-2" :class="currentId === r.id ? 'bg-paper-2' : ''" data-demo="review-history-item" @click="openReview(r)">
                <div class="truncate text-[13px] text-ink">{{ r.topic }}</div>
                <div class="font-mono text-[10.5px] text-ink-4">{{ r.paperIds.length }} 篇 · {{ timeAgo(r.createdAt) }}</div>
              </button>
              <button class="text-ink-4 opacity-0 hover:text-vermilion group-hover:opacity-100" @click="removeReview(r)"><Trash :size="13" /></button>
            </li>
          </ul>
        </div>
      </aside>

      <!-- document -->
      <section class="col-span-12 lg:col-span-8">
        <AgentTrace v-if="trace.length" class="mb-5" :trace="trace" :phase="phase" :elapsed-ms="elapsed" :started-at="startedAt" :default-open="true" />

        <article v-if="content || busy" class="paper-card relative overflow-hidden px-12 pb-12 pt-10" data-demo="review-doc">
          <div class="flex items-center justify-between border-b-[3px] border-double border-ink/70 pb-2 font-mono text-[10px] uppercase tracking-[0.2em] text-ink-3">
            <span>Related Work · 文献综述</span>
            <span>{{ citations.length }} references</span>
          </div>
          <div v-if="!content" class="mt-8 space-y-3">
            <div class="skeleton h-9 w-2/3" />
            <div class="skeleton h-4" />
            <div class="skeleton h-4 w-5/6" />
            <div class="skeleton h-4 w-4/6" />
          </div>
          <MarkdownView
            v-else
            class="review-prose mt-6"
            :source="content"
            :available="citations.map((c) => c.n)"
            :streaming="phase === 'answering'"
            @cite-enter="citeEnter"
            @cite-leave="hover = null"
            @cite-click="citeClick"
          />

          <div v-if="phase === 'done' && citations.length" class="mt-10 border-t border-rule pt-5">
            <div class="label-caps">参考文献 · References</div>
            <ol class="mt-3 space-y-2.5">
              <li v-for="{ c, p } in refPapers" :key="c.n" class="grid grid-cols-[34px_1fr] text-[13.5px] leading-relaxed text-ink-2">
                <span class="font-mono text-[12px] text-vermilion">[{{ c.n }}]</span>
                <span>
                  {{ p ? authorsShort(p.authors, 3) : '' }}.
                  <em class="font-display text-[14.5px] text-ink">{{ c.paperTitle }}</em>.
                  <span class="font-mono text-[11.5px] text-ink-3">{{ p?.arxivId ? `arXiv:${p.arxivId}` : 'PDF' }}, {{ p?.year }}</span>
                </span>
              </li>
            </ol>
          </div>

          <div v-if="phase === 'done' && content" class="mt-8 flex flex-wrap items-center gap-2 border-t border-rule-2 pt-5">
            <button class="btn btn-ghost" data-demo="export-md" @click="exportMd"><Download :size="14" />导出 Markdown</button>
            <button class="btn btn-ghost" data-demo="export-bib" @click="exportBib"><BookCopy :size="14" />导出 BibTeX</button>
            <button class="btn btn-ghost" data-demo="review-save-note" @click="saveNote"><NotebookPen :size="14" />存为笔记</button>
            <span v-if="elapsed" class="ml-auto font-mono text-[11px] text-ink-4">生成用时 {{ seconds(elapsed) }} · 本地模型</span>
          </div>
        </article>

        <div v-else class="flex h-full min-h-[520px] flex-col items-center justify-center rounded-2xl border border-dashed border-rule bg-card/40 px-10 text-center">
          <ScrollText :size="28" :stroke-width="1.3" class="text-ink-4" />
          <div class="mt-4 font-display text-[24px]">综述会在这里逐字写成</div>
          <p class="mt-2 max-w-md text-[13.5px] leading-relaxed text-ink-3">
            已为你预选 ReAct、CoT、Toolformer 与 RAG 四篇论文。点击「生成综述」，观察助理如何逐篇检索证据并组织成文。
          </p>
        </div>
      </section>
    </div>
    <CitationPopover :citation="hover?.c ?? null" :anchor="hover?.el ?? null" />
  </div>
</template>

<style scoped>
.review-prose :deep(h1) {
  font-family: var(--font-display);
  font-size: 32px;
  font-weight: 520;
  line-height: 1.15;
  letter-spacing: -0.01em;
  margin-bottom: 0.9em;
}
</style>
