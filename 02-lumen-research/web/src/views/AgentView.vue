<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  BookCopy,
  BookOpen,
  CloudDownload,
  FileText,
  GitCompare,
  MessagesSquare,
  NotebookPen,
  Plus,
  Quote,
  Search,
  Telescope,
  Trash,
} from '@lucide/vue'
import ChatMessage from '@/components/ChatMessage.vue'
import Composer from '@/components/Composer.vue'
import SourcesPanel from '@/components/SourcesPanel.vue'
import PdfViewer from '@/components/PdfViewer.vue'
import type { PdfTarget } from '@/components/PdfViewer.vue'
import { useChat } from '@/stores/chat'
import { useLibrary } from '@/stores/library'
import { useHealth } from '@/stores/health'
import { api } from '@/lib/api'
import type { Citation } from '@/lib/types'
import { timeAgo } from '@/lib/format'

const chat = useChat()
const library = useLibrary()
const health = useHealth()
const route = useRoute()
const router = useRouter()

const draft = ref('')
const scroller = ref<HTMLDivElement | null>(null)
const composer = ref<InstanceType<typeof Composer> | null>(null)
const rightTab = ref<'sources' | 'reader'>('sources')
const readerCitation = ref<Citation | null>(null)
const target = ref<PdfTarget | null>(null)
const activeCite = ref<number | null>(null)
let nonce = 0

const STARTERS = [
  { q: 'Transformer 为什么要使用多头注意力，而不是单头注意力？', tag: '文献问答' },
  { q: '比较 ReAct 和 Toolformer 让语言模型使用工具的方法有什么不同？', tag: '方法对比' },
  { q: '在 arXiv 上搜索 2023 年关于 Self-RAG 的论文，并把最相关的一篇导入文献库', tag: 'arXiv 检索 · 导入' },
  { q: '总结 LoRA 的核心思想，并保存为一篇研究笔记', tag: '写入笔记' },
  { q: '为 Transformer、RAG 和 LoRA 生成 BibTeX 引用', tag: '生成引用' },
]

const TOOLS = [
  { name: 'search_library', label: '检索文献库', icon: Search, desc: '向量检索本地论文片段，返回可引用的原文' },
  { name: 'search_arxiv', label: '检索 arXiv', icon: Telescope, desc: '调用 arXiv API 查找最新论文' },
  { name: 'import_paper', label: '导入论文', icon: CloudDownload, desc: '下载 PDF → 解析 → 向量化入库' },
  { name: 'get_paper_details', label: '论文详情', icon: FileText, desc: '读取元数据、摘要与关键概念' },
  { name: 'compare_papers', label: '对比论文', icon: GitCompare, desc: '按指定维度并列检索多篇论文' },
  { name: 'save_note', label: '保存笔记', icon: NotebookPen, desc: '把结论写入研究笔记并关联论文' },
  { name: 'generate_bibtex', label: '生成 BibTeX', icon: BookCopy, desc: '为文献库中的论文生成引用条目' },
]

const current = computed(() => chat.conversations.find((c) => c.id === chat.currentId) ?? null)
const selected = computed(() => chat.selectedMessage)
const usedTools = computed(() => {
  const s = new Set<string>()
  chat.messages.forEach((m) => m.trace.forEach((t) => t.type === 'tool' && s.add(t.name)))
  return s
})

async function scrollToBottom(force = false) {
  await nextTick()
  const el = scroller.value
  if (!el) return
  const near = el.scrollHeight - el.scrollTop - el.clientHeight < 260
  if (force || near) el.scrollTo({ top: el.scrollHeight, behavior: force ? 'auto' : 'smooth' })
}

watch(
  () => {
    const last = chat.messages[chat.messages.length - 1]
    return `${chat.messages.length}|${last?.content.length ?? 0}|${last?.trace.length ?? 0}`
  },
  () => void scrollToBottom(),
)

async function send(text: string) {
  rightTab.value = 'sources'
  readerCitation.value = null
  void scrollToBottom(true)
  await chat.send(text, (id) => void router.replace(`/agent/${id}`))
}

function newChat() {
  if (chat.streaming) return
  void router.push('/agent')
  void chat.open(null)
  readerCitation.value = null
  rightTab.value = 'sources'
  nextTick(() => composer.value?.focus())
}

function openCitation(c: Citation) {
  readerCitation.value = c
  rightTab.value = 'reader'
  activeCite.value = c.n
  target.value = { page: c.page, text: c.text, nonce: ++nonce }
}

function openInReader() {
  const c = readerCitation.value
  if (!c) return
  void router.push({ path: `/reader/${c.paperId}`, query: { page: String(c.page), chunk: c.chunkId ?? undefined } })
}

async function removeConversation(id: string) {
  await chat.remove(id)
  if (route.params.id === id) void router.replace('/agent')
}

watch(
  () => route.params.id as string | undefined,
  (id) => {
    if ((id ?? null) !== chat.currentId && !chat.streaming) void chat.open(id ?? null).then(() => scrollToBottom(true))
  },
)

onMounted(async () => {
  void chat.loadConversations()
  const id = route.params.id as string | undefined
  const q = typeof route.query.q === 'string' ? route.query.q : null
  if (q) {
    await chat.open(null)
    void router.replace('/agent')
    if (route.query.send === '1') void send(q)
    else draft.value = q
    return
  }
  if (id) await chat.open(id)
  else if (chat.currentId && !chat.streaming) void router.replace(`/agent/${chat.currentId}`)
  void scrollToBottom(true)
  composer.value?.focus()
})

function paperShort(id: string) {
  const p = library.byId.get(id)
  return p?.shortName ?? p?.title ?? id
}

</script>

<template>
  <div class="flex h-[calc(100vh-var(--banner-h,0px))] min-h-0">
    <!-- left: conversations + toolbox -->
    <aside class="flex w-[252px] shrink-0 flex-col border-r border-rule bg-paper-2/30">
      <div class="flex items-center justify-between px-5 pb-3 pt-7">
        <div>
          <div class="label-caps">Agent · 研究助理</div>
          <div class="mt-1 font-display text-[22px] font-[540] leading-tight">对话</div>
        </div>
        <button class="btn btn-ghost !px-2.5 !py-1.5 text-[12.5px]" data-demo="new-chat" @click="newChat"><Plus :size="14" />新对话</button>
      </div>
      <div class="min-h-0 flex-1 overflow-y-auto px-3">
        <TransitionGroup name="list" tag="ul" class="space-y-0.5">
          <li v-for="c in chat.conversations" :key="c.id">
            <RouterLink
              :to="`/agent/${c.id}`"
              class="group flex items-start gap-2 rounded-lg px-3 py-2.5 transition-colors"
              :class="c.id === chat.currentId ? 'bg-card text-ink shadow-[0_1px_0_rgba(27,26,23,0.04)]' : 'text-ink-2 hover:bg-card/60'"
              data-demo="conversation-item"
            >
              <MessagesSquare :size="14" class="mt-[3px] shrink-0" :class="c.id === chat.currentId ? 'text-vermilion' : 'text-ink-4'" />
              <div class="min-w-0 flex-1">
                <div class="line-clamp-2 text-[13px] leading-snug">{{ c.title }}</div>
                <div class="mt-0.5 font-mono text-[10.5px] text-ink-4">{{ timeAgo(c.updatedAt) }} · {{ c.messageCount }} 条</div>
              </div>
              <button class="mt-0.5 shrink-0 text-ink-4 opacity-0 transition-opacity hover:text-vermilion group-hover:opacity-100" title="删除对话" @click.prevent.stop="removeConversation(c.id)">
                <Trash :size="13" />
              </button>
            </RouterLink>
          </li>
        </TransitionGroup>
        <p v-if="!chat.conversations.length" class="px-3 py-6 text-center text-[12.5px] text-ink-4">还没有对话，从右侧提一个问题吧</p>
      </div>
      <div class="border-t border-rule px-4 pb-4 pt-3.5" data-demo="toolbox">
        <div class="flex items-center justify-between">
          <span class="label-caps !text-[9.5px]">Toolbox · 可调用工具</span>
          <span class="font-mono text-[10px] text-ink-4">{{ TOOLS.length }}</span>
        </div>
        <ul class="mt-2.5 space-y-1">
          <li v-for="t in TOOLS" :key="t.name" class="group relative flex items-center gap-2 text-[12px]" :title="t.desc">
            <component :is="t.icon" :size="12.5" :class="usedTools.has(t.name) ? 'text-vermilion' : 'text-viridian'" />
            <span class="font-mono text-[11px] text-ink-2">{{ t.name }}</span>
            <span class="ml-auto text-[11px] text-ink-4">{{ t.label }}</span>
          </li>
        </ul>
      </div>
    </aside>

    <!-- center: thread -->
    <section class="flex min-w-0 flex-1 flex-col">
      <header class="flex items-center gap-3 border-b border-rule px-8 py-3.5">
        <div class="min-w-0">
          <div class="truncate font-display text-[19px] text-ink">{{ current?.title ?? '新的研究对话' }}</div>
          <div class="text-[11.5px] text-ink-3">
            ReAct 智能体 · 检索范围 {{ library.papers.length }} 篇论文 · {{ health.info?.chatModel ?? 'qwen3:4b-instruct-8k' }}
          </div>
        </div>
      </header>

      <div ref="scroller" class="min-h-0 flex-1 overflow-y-auto" data-demo="thread">
        <div class="mx-auto max-w-[780px] px-8 py-8">
          <div v-if="chat.loadingConversation" class="space-y-4">
            <div class="skeleton h-12 w-2/3 justify-self-end" />
            <div class="skeleton h-40" />
          </div>

          <!-- empty state -->
          <div v-else-if="!chat.messages.length" class="animate-rise pt-6">
            <div class="label-caps flex items-center gap-2"><span class="h-px w-6 bg-vermilion" />Ask the archive</div>
            <h2 class="mt-3 font-display text-[40px] font-[460] leading-[1.08] tracking-[-0.01em]">
              今天想<em class="text-viridian">研究</em>什么？
            </h2>
            <p class="mt-3 max-w-lg text-[14px] leading-relaxed text-ink-3">
              研究助理会先思考，再决定调用哪些工具——检索文献库、查询 arXiv、对比方法或写入笔记——每一步都会记录在研究日志中，回答里的每个论断都附带可点击的原文出处。
            </p>
            <div class="mt-7 grid gap-2.5">
              <button
                v-for="(s, i) in STARTERS"
                :key="s.q"
                class="group flex animate-rise items-center gap-4 rounded-xl border border-rule-2 bg-card/60 px-4 py-3.5 text-left transition-all hover:-translate-y-px hover:border-rule hover:bg-card"
                :style="{ animationDelay: `${i * 60}ms` }"
                data-demo="starter"
                @click="send(s.q)"
              >
                <span class="font-display text-[20px] italic text-ink-4">{{ String(i + 1).padStart(2, '0') }}</span>
                <span class="flex-1 text-[14.5px] text-ink-2 group-hover:text-ink">{{ s.q }}</span>
                <span class="chip shrink-0 !text-[10.5px]">{{ s.tag }}</span>
              </button>
            </div>
          </div>

          <div v-else class="space-y-7">
            <ChatMessage
              v-for="m in chat.messages"
              :key="m.id"
              :message="m"
              :selected="m.role === 'assistant' && selected?.id === m.id"
              :active-cite="selected?.id === m.id ? activeCite : null"
              @select="chat.selectedMessageId = m.id"
              @open-citation="(c) => ((chat.selectedMessageId = m.id), openCitation(c))"
            />
          </div>
        </div>
      </div>

      <div class="mx-auto w-full max-w-[780px] px-8 pb-6 pt-2">
        <Composer ref="composer" v-model="draft" :busy="chat.streaming" :model-label="`${health.info?.chatModel ?? 'qwen3:4b-instruct-8k'} · 本地推理 · $0`" @send="send" @stop="chat.stop()" />
      </div>
    </section>

    <!-- right: sources / reader -->
    <aside class="flex w-[400px] shrink-0 flex-col border-l border-rule bg-paper-2/30 2xl:w-[460px]">
      <div class="flex items-center gap-1 border-b border-rule px-4 pb-0 pt-5">
        <button
          class="flex items-center gap-1.5 border-b-2 px-3 pb-2.5 text-[13px] transition-colors"
          :class="rightTab === 'sources' ? 'border-vermilion text-ink' : 'border-transparent text-ink-3 hover:text-ink'"
          data-demo="tab-sources"
          @click="rightTab = 'sources'"
        >
          <Quote :size="13" />引用来源
          <span class="font-mono text-[10.5px] text-ink-4">{{ selected?.citations.length ?? 0 }}</span>
        </button>
        <button
          class="flex items-center gap-1.5 border-b-2 px-3 pb-2.5 text-[13px] transition-colors"
          :class="rightTab === 'reader' ? 'border-vermilion text-ink' : 'border-transparent text-ink-3 hover:text-ink'"
          data-demo="tab-reader"
          @click="rightTab = 'reader'"
        >
          <BookOpen :size="13" />原文定位
        </button>
      </div>

      <div v-show="rightTab === 'sources'" class="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <SourcesPanel :citations="selected?.citations ?? []" :used-text="selected?.content" :active="activeCite" @open="openCitation" />
      </div>

      <div v-show="rightTab === 'reader'" class="flex min-h-0 flex-1 flex-col" data-demo="reader-pane">
        <template v-if="readerCitation">
          <div class="border-b border-rule-2 px-4 py-3">
            <div class="flex items-center gap-2">
              <span class="cite !m-0 !align-middle">{{ readerCitation.n }}</span>
              <span class="truncate text-[13px] font-semibold">{{ paperShort(readerCitation.paperId) }}</span>
              <span class="font-mono text-[10.5px] text-ink-4">p.{{ readerCitation.page }}</span>
              <button class="btn btn-quiet ml-auto !px-2 !py-1 text-[12px]" data-demo="open-in-reader" @click="openInReader"><BookOpen :size="13" />在阅读器打开</button>
            </div>
            <div class="mt-1 line-clamp-1 font-display text-[12.5px] italic text-ink-3">{{ readerCitation.paperTitle }}</div>
          </div>
          <div class="min-h-0 flex-1">
            <PdfViewer :url="api.pdfUrl(readerCitation.paperId)" :target="target" compact />
          </div>
        </template>
        <div v-else class="flex flex-1 flex-col items-center justify-center px-8 text-center text-ink-4">
          <BookOpen :size="22" :stroke-width="1.4" />
          <p class="mt-2 text-[12.5px] leading-relaxed">点击回答中的 <span class="cite !align-middle">1</span> 引用标记，<br />这里会打开 PDF 并高亮对应原文。</p>
        </div>
      </div>
    </aside>
  </div>
</template>
