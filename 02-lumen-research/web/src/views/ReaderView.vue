<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ArrowUpRight,
  BookOpen,
  FileText,
  Lightbulb,
  LoaderCircle,
  MessagesSquare,
  NotebookPen,
  RefreshCw,
  Search,
  Sparkles,
} from '@lucide/vue'
import PdfViewer from '@/components/PdfViewer.vue'
import type { PdfTarget } from '@/components/PdfViewer.vue'
import MarkdownView from '@/components/MarkdownView.vue'
import CitationPopover from '@/components/CitationPopover.vue'
import EmptyState from '@/components/EmptyState.vue'
import { useLibrary } from '@/stores/library'
import { useNotes } from '@/stores/notes'
import { useToast } from '@/stores/toast'
import { api } from '@/lib/api'
import { streamSse } from '@/lib/sse'
import type { Citation, Paper } from '@/lib/types'
import { authorsShort, seconds } from '@/lib/format'

const route = useRoute()
const router = useRouter()
const library = useLibrary()
const notes = useNotes()
const toast = useToast()

const tab = ref<'summary' | 'explain' | 'ask'>('summary')
const filter = ref('')
const target = ref<PdfTarget | null>(null)
let nonce = 0

const paperId = computed(() => (route.params.id as string | undefined) ?? library.papers[0]?.id ?? null)
const paper = computed<Paper | null>(() => (paperId.value ? library.byId.get(paperId.value) ?? null : null))
const listed = computed(() => {
  const q = filter.value.trim().toLowerCase()
  return library.papers.filter((p) => !q || `${p.title} ${p.shortName ?? ''}`.toLowerCase().includes(q))
})

/* ---------- summary ---------- */
const summary = ref('')
const summaryState = ref<'idle' | 'loading' | 'streaming' | 'done' | 'error'>('idle')
const summaryMs = ref<number | null>(null)
const summaryCached = ref(false)
let summaryCtl: AbortController | null = null

const sections = computed(() => {
  const parts = summary.value.split(/^###\s+/m).filter((s) => s.trim())
  return parts.map((p) => {
    const nl = p.indexOf('\n')
    return nl < 0 ? { title: p.trim(), body: '' } : { title: p.slice(0, nl).trim(), body: p.slice(nl + 1).trim() }
  })
})
const SECTION_EN: Record<string, string> = { 'TL;DR': 'Too long; didn’t read', 主要贡献: 'Contributions', 方法: 'Method', 实验: 'Experiments', 局限: 'Limitations' }

async function loadSummary(regenerate = false) {
  const p = paper.value
  if (!p) return
  summaryCtl?.abort()
  summaryCtl = new AbortController()
  summary.value = ''
  summaryState.value = 'loading'
  summaryCached.value = false
  const started = performance.now()
  try {
    await streamSse(
      `/api/papers/${encodeURIComponent(p.id)}/summary?regenerate=${regenerate}`,
      {
        token: (d: { text: string }) => {
          summaryState.value = 'streaming'
          summary.value += d.text
        },
        done: (d: { cached: boolean }) => {
          summaryCached.value = d.cached
          summaryState.value = 'done'
          summaryMs.value = Math.round(performance.now() - started)
          if (!d.cached) void library.load(true)
        },
        error: (d: { message: string }) => {
          summaryState.value = 'error'
          toast.error('摘要生成失败', d.message)
        },
      },
      { signal: summaryCtl.signal },
    )
  } catch (e) {
    summaryState.value = 'error'
    toast.error('摘要生成失败', (e as Error).message)
  }
  const st = summaryState.value as string
  if (st === 'streaming' || st === 'loading') summaryState.value = 'done'
}

async function saveSummaryNote() {
  const p = paper.value
  if (!p || !summary.value) return
  const note = await notes.create(`${p.shortName ?? p.title} · 结构化摘要`, summary.value, [p.id])
  toast.success('已保存到研究笔记', note.title)
}

/* ---------- explain ---------- */
const selection = ref<{ text: string; page: number } | null>(null)
const explainFor = ref<{ text: string; page: number } | null>(null)
const explanation = ref('')
const explainState = ref<'idle' | 'streaming' | 'done'>('idle')
let explainCtl: AbortController | null = null

async function explain(sel = selection.value) {
  const p = paper.value
  if (!p || !sel) return
  tab.value = 'explain'
  explainCtl?.abort()
  explainCtl = new AbortController()
  explainFor.value = sel
  explanation.value = ''
  explainState.value = 'streaming'
  try {
    await streamSse(
      `/api/papers/${encodeURIComponent(p.id)}/explain`,
      {
        token: (d: { text: string }) => (explanation.value += d.text),
        error: (d: { message: string }) => toast.error('解释失败', d.message),
      },
      { body: { text: sel.text, page: sel.page }, signal: explainCtl.signal },
    )
  } catch (e) {
    toast.error('解释失败', (e as Error).message)
  }
  explainState.value = 'done'
}

function onSelection(s: { text: string; page: number } | null) {
  if (s) selection.value = s
}

/* ---------- ask ---------- */
interface QA {
  q: string
  answer: string
  citations: Citation[]
  state: 'streaming' | 'done' | 'error'
  ms?: number
}
const question = ref('')
const qa = ref<QA[]>([])
const asking = computed(() => qa.value.some((x) => x.state === 'streaming'))
const askScroll = ref<HTMLDivElement | null>(null)
const hover = ref<{ c: Citation; el: HTMLElement } | null>(null)
const activeCite = ref<number | null>(null)
let askCtl: AbortController | null = null

const ASK_STARTERS = computed(() => {
  const name = paper.value?.shortName ?? '这篇论文'
  return [`${name} 解决了什么问题？`, `${name} 的核心方法是怎样的？`, `${name} 在哪些数据集上做了实验，效果如何？`]
})

async function ask(text = question.value) {
  const p = paper.value
  const q = text.trim()
  if (!p || !q || asking.value) return
  question.value = ''
  tab.value = 'ask'
  qa.value.push({ q, answer: '', citations: [], state: 'streaming' })
  const item = qa.value[qa.value.length - 1]
  const started = performance.now()
  askCtl = new AbortController()
  await nextTick()
  askScroll.value?.scrollTo({ top: askScroll.value.scrollHeight, behavior: 'smooth' })
  try {
    await streamSse(
      `/api/papers/${encodeURIComponent(p.id)}/ask`,
      {
        citation: (c: Citation) => item.citations.push(c),
        token: (d: { text: string }) => (item.answer += d.text),
        done: () => {
          item.state = 'done'
          item.ms = Math.round(performance.now() - started)
        },
        error: (d: { message: string }) => {
          item.state = 'error'
          item.answer ||= `> ${d.message}`
        },
      },
      { body: { question: q }, signal: askCtl.signal },
    )
  } catch (e) {
    item.state = 'error'
    item.answer ||= `> ${(e as Error).message}`
  }
  if (item.state === 'streaming') item.state = 'done'
}

function citeEnter(item: QA, n: number, el: HTMLElement) {
  const c = item.citations.find((x) => x.n === n)
  if (c) hover.value = { c, el }
}
function citeClick(item: QA, n: number) {
  const c = item.citations.find((x) => x.n === n)
  hover.value = null
  if (!c) return
  activeCite.value = n
  target.value = { page: c.page, text: c.text, nonce: ++nonce }
}

/* ---------- paper switching ---------- */
function reset() {
  summaryCtl?.abort()
  explainCtl?.abort()
  askCtl?.abort()
  summary.value = ''
  summaryState.value = 'idle'
  summaryMs.value = null
  selection.value = null
  explainFor.value = null
  explanation.value = ''
  explainState.value = 'idle'
  qa.value = []
  activeCite.value = null
}

async function applyQueryTarget() {
  const page = Number(route.query.page ?? 0)
  const chunk = route.query.chunk as string | undefined
  if (!page || !paperId.value) return
  let text: string | null = null
  if (chunk) {
    try {
      const chunks = await fetch(`/api/papers/${encodeURIComponent(paperId.value)}/chunks`).then((r) => r.json())
      text = (chunks as { id: string; text: string }[]).find((c) => c.id === chunk)?.text ?? null
    } catch {
      text = null
    }
  }
  target.value = { page, text, nonce: ++nonce }
}

watch(
  () => paper.value?.id,
  (id, old) => {
    if (id === old) return
    reset()
    target.value = null
    if (paper.value?.hasSummary) void loadSummary()
    void applyQueryTarget()
  },
  { immediate: true },
)
watch(
  () => `${route.query.page ?? ''}|${route.query.chunk ?? ''}`,
  () => void applyQueryTarget(),
)
onBeforeUnmount(reset)

function select(p: Paper) {
  void router.push(`/reader/${p.id}`)
}
</script>

<template>
  <div class="flex h-[calc(100vh-var(--banner-h,0px))] min-h-0">
    <!-- left: paper list -->
    <aside class="flex w-[232px] shrink-0 flex-col border-r border-rule bg-paper-2/30">
      <div class="px-5 pb-3 pt-7">
        <div class="label-caps">Reader · 论文阅读</div>
        <label class="relative mt-3 flex items-center">
          <Search :size="13" class="pointer-events-none absolute left-2.5 text-ink-4" />
          <input v-model="filter" class="field !py-1.5 !pl-8 !text-[12.5px]" placeholder="筛选论文…" />
        </label>
      </div>
      <ul class="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-3 pb-4">
        <li v-for="p in listed" :key="p.id">
          <button
            class="w-full rounded-lg px-3 py-2.5 text-left transition-colors"
            :class="p.id === paper?.id ? 'bg-card shadow-[0_1px_0_rgba(27,26,23,0.04)]' : 'hover:bg-card/60'"
            data-demo="paper-select"
            :data-paper-id="p.id"
            @click="select(p)"
          >
            <div class="flex items-center gap-1.5">
              <span class="text-[12.5px] font-semibold" :class="p.id === paper?.id ? 'text-viridian' : 'text-ink'">{{ p.shortName ?? 'Paper' }}</span>
              <span class="font-mono text-[10px] text-ink-4">{{ p.year }}</span>
              <span v-if="p.hasSummary" class="ml-auto h-1.5 w-1.5 rounded-full bg-viridian/70" title="已有摘要" />
            </div>
            <div class="mt-0.5 line-clamp-2 font-display text-[12.5px] leading-snug text-ink-3">{{ p.title }}</div>
          </button>
        </li>
      </ul>
    </aside>

    <template v-if="paper">
      <!-- center: pdf -->
      <section class="flex min-w-0 flex-1 flex-col">
        <header class="border-b border-rule px-7 pb-3.5 pt-6">
          <div class="flex items-center gap-2 text-[11.5px] text-ink-3">
            <span class="chip chip-viridian !py-0 font-semibold">{{ paper.shortName }}</span>
            <span class="font-mono">{{ paper.arxivId ? `arXiv:${paper.arxivId}` : 'PDF 上传' }}</span>
            <span class="font-mono">· {{ paper.year }} · {{ paper.pageCount }} 页</span>
            <a v-if="paper.arxivId" :href="`https://arxiv.org/abs/${paper.arxivId}`" target="_blank" rel="noopener" class="ml-auto flex items-center gap-0.5 hover:text-viridian">arXiv<ArrowUpRight :size="12" /></a>
          </div>
          <h1 class="mt-2 line-clamp-2 font-display text-[24px] font-[540] leading-tight" data-demo="reader-title">{{ paper.title }}</h1>
          <div class="mt-1 text-[12.5px] text-ink-3">{{ authorsShort(paper.authors, 5) }}</div>
        </header>
        <div class="min-h-0 flex-1">
          <PdfViewer :key="paper.id" :url="api.pdfUrl(paper.id)" :target="target" @selection="onSelection" @explain="explain" />
        </div>
      </section>

      <!-- right: AI panel -->
      <aside class="flex w-[430px] shrink-0 flex-col border-l border-rule bg-paper-2/30 2xl:w-[480px]" data-demo="ai-panel">
        <div class="px-5 pt-6">
          <div class="label-caps flex items-center gap-2"><Sparkles :size="12" class="text-vermilion" />AI 阅读助手</div>
          <div class="mt-3 flex gap-1 rounded-full border border-rule bg-paper-2/70 p-1">
            <button
              v-for="t in [
                { key: 'summary', label: '结构化摘要', icon: FileText },
                { key: 'explain', label: '解释选段', icon: Lightbulb },
                { key: 'ask', label: '论文问答', icon: MessagesSquare },
              ] as const"
              :key="t.key"
              class="flex flex-1 items-center justify-center gap-1.5 rounded-full px-2 py-1.5 text-[12.5px] transition-all"
              :class="tab === t.key ? 'bg-card text-ink shadow-[0_1px_2px_rgba(27,26,23,0.08)]' : 'text-ink-3 hover:text-ink'"
              :data-demo="`reader-tab-${t.key}`"
              @click="tab = t.key"
            >
              <component :is="t.icon" :size="13" />{{ t.label }}
            </button>
          </div>
        </div>

        <!-- summary -->
        <div v-show="tab === 'summary'" class="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-4" data-demo="reader-summary">
          <div v-if="summaryState === 'idle'" class="rounded-xl border border-dashed border-rule bg-card/50 px-6 py-8 text-center">
            <FileText :size="22" :stroke-width="1.4" class="mx-auto text-ink-4" />
            <div class="mt-3 font-display text-[18px]">为这篇论文生成结构化摘要</div>
            <p class="mt-1.5 text-[12.5px] leading-relaxed text-ink-3">从正文检索关键段落，按 TL;DR / 贡献 / 方法 / 实验 / 局限 五个部分整理。</p>
            <button class="btn btn-primary mt-5" data-demo="reader-summary-btn" @click="loadSummary()"><Sparkles :size="14" />生成摘要</button>
          </div>
          <div v-else-if="summaryState === 'loading'" class="space-y-3">
            <div class="flex items-center gap-2 text-[12.5px] text-ink-3"><LoaderCircle :size="14" class="animate-spin text-viridian" />正在检索关键段落并撰写摘要…</div>
            <div v-for="i in 4" :key="i" class="skeleton h-20" />
          </div>
          <template v-else>
            <div class="space-y-3">
              <TransitionGroup name="list">
                <section v-for="(s, i) in sections" :key="s.title" class="rounded-xl border border-rule-2 bg-card/70 px-4 py-3.5" data-demo="summary-section">
                  <div class="flex items-baseline gap-2">
                    <span class="font-mono text-[10px] text-ink-4">§{{ i + 1 }}</span>
                    <span class="text-[13px] font-semibold" :class="s.title === 'TL;DR' ? 'text-vermilion' : 'text-viridian'">{{ s.title }}</span>
                    <span class="smallcaps ml-auto font-display text-[12px] italic text-ink-4">{{ SECTION_EN[s.title] ?? '' }}</span>
                  </div>
                  <MarkdownView
                    class="mt-1.5"
                    :source="s.body"
                    compact
                    :streaming="summaryState === 'streaming' && i === sections.length - 1"
                    :class="s.title === 'TL;DR' ? '[&_p]:font-display [&_p]:text-[16px]' : ''"
                  />
                </section>
              </TransitionGroup>
            </div>
            <div v-if="summaryState === 'done'" class="mt-4 flex items-center gap-2 text-[11.5px] text-ink-4">
              <span class="font-mono">{{ summaryCached ? '已缓存' : `生成用时 ${seconds(summaryMs)}` }}</span>
              <button class="btn btn-quiet ml-auto !px-2 !py-1 text-[12px]" data-demo="reader-save-note" @click="saveSummaryNote"><NotebookPen :size="13" />存为笔记</button>
              <button class="btn btn-quiet !px-2 !py-1 text-[12px]" @click="loadSummary(true)"><RefreshCw :size="13" />重新生成</button>
            </div>
          </template>
        </div>

        <!-- explain -->
        <div v-show="tab === 'explain'" class="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-4" data-demo="reader-explain">
          <div class="rounded-xl border border-rule-2 bg-card/70 p-4">
            <div class="flex items-center justify-between">
              <span class="label-caps !text-[9.5px]">选中的原文</span>
              <span v-if="(explainFor ?? selection)?.page" class="font-mono text-[10.5px] text-ink-4">p.{{ (explainFor ?? selection)?.page }}</span>
            </div>
            <blockquote v-if="selection || explainFor" class="mt-2 line-clamp-6 border-l-2 border-ochre pl-3 font-display text-[14px] italic leading-relaxed text-ink-2">
              {{ (selection ?? explainFor)?.text }}
            </blockquote>
            <p v-else class="mt-2 text-[12.5px] leading-relaxed text-ink-3">在左侧 PDF 中拖选一段文字（公式、术语或整段推导均可），然后点击下方按钮。</p>
            <button class="btn btn-primary mt-3 w-full justify-center" :disabled="!selection || explainState === 'streaming'" data-demo="explain-selection-btn" @click="explain()">
              <Lightbulb :size="14" />解释选中内容
            </button>
          </div>
          <div v-if="explainFor" class="mt-4">
            <div class="flex items-center gap-2">
              <span class="label-caps !text-[9.5px]">导师讲解</span>
              <LoaderCircle v-if="explainState === 'streaming' && !explanation" :size="13" class="animate-spin text-viridian" />
            </div>
            <MarkdownView class="mt-2" :source="explanation" :streaming="explainState === 'streaming'" data-demo="explain-output" />
          </div>
        </div>

        <!-- ask -->
        <div v-show="tab === 'ask'" class="flex min-h-0 flex-1 flex-col" data-demo="reader-ask">
          <div ref="askScroll" class="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 pb-4 pt-4">
            <div v-if="!qa.length" class="space-y-2">
              <p class="text-[12.5px] leading-relaxed text-ink-3">只在《{{ paper.shortName ?? paper.title }}》的 {{ paper.chunkCount }} 个片段中检索作答，并标注页码。</p>
              <button v-for="s in ASK_STARTERS" :key="s" class="block w-full rounded-lg border border-rule-2 bg-card/60 px-3 py-2 text-left text-[13px] text-ink-2 hover:border-rule hover:bg-card" data-demo="reader-ask-starter" @click="ask(s)">
                {{ s }}
              </button>
            </div>
            <div v-for="(item, i) in qa" :key="i" class="animate-rise">
              <div class="flex justify-end">
                <div class="max-w-[85%] rounded-2xl rounded-br-md bg-paper-3/70 px-3.5 py-2 text-[13.5px]">{{ item.q }}</div>
              </div>
              <div class="mt-3">
                <div v-if="!item.answer && item.state === 'streaming'" class="flex items-center gap-2 text-[12.5px] text-ink-3">
                  <LoaderCircle :size="13" class="animate-spin text-viridian" />检索到 {{ item.citations.length }} 个相关片段，正在作答…
                </div>
                <MarkdownView
                  :source="item.answer"
                  compact
                  :available="item.citations.map((c) => c.n)"
                  :streaming="item.state === 'streaming'"
                  :active-cite="activeCite"
                  data-demo="reader-answer"
                  @cite-enter="(n: number, el: HTMLElement) => citeEnter(item, n, el)"
                  @cite-leave="hover = null"
                  @cite-click="(n: number) => citeClick(item, n)"
                />
                <div v-if="item.state === 'done' && item.citations.length" class="mt-2 flex flex-wrap gap-1.5">
                  <button
                    v-for="c in item.citations"
                    :key="c.n"
                    class="chip hover:border-vermilion/40 hover:text-vermilion"
                    data-demo="reader-cite-chip"
                    @click="citeClick(item, c.n)"
                  >
                    <span class="font-mono">[{{ c.n }}]</span> p.{{ c.page }}
                  </button>
                  <span v-if="item.ms" class="ml-auto self-center font-mono text-[10.5px] text-ink-4">{{ seconds(item.ms) }}</span>
                </div>
              </div>
            </div>
          </div>
          <form class="flex items-center gap-2 border-t border-rule-2 px-4 py-3" @submit.prevent="ask()">
            <input v-model="question" class="field flex-1 !text-[13.5px]" placeholder="就这篇论文提问…" data-demo="reader-ask-input" />
            <button class="btn btn-primary !px-3" :disabled="!question.trim() || asking" data-demo="reader-ask-send"><ArrowUpRight :size="15" /></button>
          </form>
        </div>
      </aside>
      <CitationPopover :citation="hover?.c ?? null" :anchor="hover?.el ?? null" />
    </template>

    <div v-else class="flex flex-1 items-center justify-center">
      <EmptyState :icon="BookOpen" title="还没有可以阅读的论文" body="先在文献库中导入一篇论文。">
        <RouterLink to="/library" class="btn btn-primary">前往文献库</RouterLink>
      </EmptyState>
    </div>
  </div>
</template>
