<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  ArrowUpRight,
  BookOpen,
  CloudDownload,
  FileText,
  MessagesSquare,
  Network,
  NotebookPen,
  ScrollText,
  Sparkles,
  Trash,
} from '@lucide/vue'
import ImportDialog from '@/components/ImportDialog.vue'
import { api } from '@/lib/api'
import { useLibrary } from '@/stores/library'
import type { Activity, Dashboard } from '@/lib/types'
import { longDate, timeAgo } from '@/lib/format'

const router = useRouter()
const data = ref<Dashboard | null>(null)
const error = ref<string | null>(null)
const question = ref('')
const importOpen = ref(false)
const library = useLibrary()

function closeImport() {
  importOpen.value = false
  if (library.activeJobs.length) void router.push('/library')
}

const STARTERS = [
  'LoRA 和全量微调相比，节省显存的原理是什么？',
  'ReAct 与 Chain-of-Thought 有什么本质区别？',
  'RAG 中的检索器和生成器是如何联合训练的？',
]

onMounted(async () => {
  try {
    data.value = await api.dashboard()
  } catch (e) {
    error.value = (e as Error).message
  }
})

const greeting = computed(() => {
  const h = new Date().getHours()
  if (h < 6) return '夜深了，研究者'
  if (h < 12) return '早上好，研究者'
  if (h < 18) return '下午好，研究者'
  return '晚上好，研究者'
})

const stats = computed(() => {
  const s = data.value?.stats
  return [
    { label: '论文', en: 'Papers', value: s?.papers ?? 0 },
    { label: '页', en: 'Pages', value: s?.pages ?? 0 },
    { label: '向量片段', en: 'Chunks', value: s?.chunks ?? 0 },
    { label: '概念', en: 'Concepts', value: s?.concepts ?? 0 },
    { label: '笔记', en: 'Notes', value: s?.notes ?? 0 },
    { label: '对话', en: 'Dialogues', value: s?.conversations ?? 0 },
  ]
})

const yearMax = computed(() => Math.max(1, ...(data.value?.years.map((y) => y.count) ?? [1])))

const actions = [
  { demo: 'quick-ask', icon: MessagesSquare, title: '向研究助理提问', body: 'ReAct 智能体检索文献库，带引用作答', to: '/agent' },
  { demo: 'quick-import', icon: CloudDownload, title: '导入新论文', body: 'arXiv 检索 / 编号 / PDF 上传，自动向量化', to: '' },
  { demo: 'quick-review', icon: ScrollText, title: '生成文献综述', body: '选择论文，流式撰写 Related Work', to: '/review' },
  { demo: 'quick-graph', icon: Network, title: '探索知识图谱', body: '论文 × 概念 × 语义相似度', to: '/graph' },
]

const activityIcon: Record<Activity['kind'], unknown> = {
  import: CloudDownload,
  note: NotebookPen,
  chat: MessagesSquare,
  review: ScrollText,
  summary: FileText,
  delete: Trash,
}

function ask(q?: string) {
  const text = (q ?? question.value).trim()
  if (!text) return router.push('/agent')
  return router.push({ path: '/agent', query: { q: text, send: '1' } })
}

function act(a: (typeof actions)[number]) {
  if (a.demo === 'quick-import') importOpen.value = true
  else void router.push(a.to)
}

function openActivity(a: Activity) {
  if (a.kind === 'import' && a.refId) void router.push(`/reader/${a.refId}`)
  else if (a.kind === 'note' && a.refId) void router.push(`/notes/${a.refId}`)
  else if (a.kind === 'chat' && a.refId) void router.push(`/agent/${a.refId}`)
  else if (a.kind === 'review') void router.push('/review')
  else if (a.kind === 'summary' && a.refId) void router.push(`/reader/${a.refId}`)
}
</script>

<template>
  <div class="mx-auto max-w-[1240px] px-10 pb-16 pt-8">
    <!-- masthead -->
    <div class="flex items-center justify-between border-b-[3px] border-double border-ink/80 pb-2 font-mono text-[10.5px] uppercase tracking-[0.18em] text-ink-3">
      <span>{{ longDate() }}</span>
      <span class="hidden md:inline">Vol. I · 本地大模型 · RAG · Tool Calling</span>
      <span>Lumen Research Journal</span>
    </div>

    <section class="grid grid-cols-12 gap-10 border-b border-rule py-10">
      <div class="col-span-12 animate-rise lg:col-span-7">
        <div class="label-caps flex items-center gap-2"><span class="h-px w-6 bg-vermilion" />{{ greeting }}</div>
        <h1 class="mt-4 font-display text-[54px] font-[480] leading-[1.02] tracking-[-0.02em] text-ink">
          把论文读薄，<br />
          把问题<em class="text-viridian">问透</em>。
        </h1>
        <p class="mt-5 max-w-xl text-[15px] leading-[1.8] text-ink-2">
          求索 Lumen 是运行在本地的 AI 科研助手：它会检索你的文献库、调用 arXiv、比较方法、撰写综述，
          并为每一个论断标注可追溯的原文出处。
        </p>

        <form class="mt-7 flex items-center gap-2 rounded-2xl border border-rule bg-card/90 p-2 pl-5 shadow-[var(--shadow-paper)] focus-within:border-viridian-3/60" @submit.prevent="ask()">
          <Sparkles :size="17" class="shrink-0 text-vermilion" />
          <input
            v-model="question"
            class="min-w-0 flex-1 bg-transparent py-2 font-display text-[17px] text-ink outline-none placeholder:italic placeholder:text-ink-4"
            placeholder="问一个研究问题，例如：多头注意力为什么有效？"
            data-demo="home-ask-input"
          />
          <button class="btn btn-primary" data-demo="home-ask-send">提问<ArrowUpRight :size="15" /></button>
        </form>
        <div class="mt-3 flex flex-wrap gap-2">
          <button v-for="s in STARTERS" :key="s" class="chip hover:border-viridian/40 hover:text-viridian" @click="ask(s)">{{ s }}</button>
        </div>
      </div>

      <!-- stats -->
      <div class="col-span-12 lg:col-span-5">
        <div class="grid grid-cols-3 border-l border-t border-rule" data-demo="home-stats">
          <div v-for="(s, i) in stats" :key="s.en" class="animate-rise border-b border-r border-rule px-5 py-5" :style="{ animationDelay: `${i * 60}ms` }">
            <div class="font-display text-[40px] font-[420] leading-none tabular-nums text-ink">{{ s.value }}</div>
            <div class="mt-2 flex items-baseline gap-1.5">
              <span class="text-[12.5px] text-ink-2">{{ s.label }}</span>
              <span class="smallcaps font-display text-[12px] italic text-ink-4">{{ s.en }}</span>
            </div>
          </div>
        </div>
        <div class="mt-5 rounded-xl border border-rule-2 bg-card/60 p-4">
          <div class="flex items-center justify-between">
            <span class="label-caps">文献年代分布</span>
            <span class="font-mono text-[10.5px] text-ink-4">by year</span>
          </div>
          <div class="mt-3 flex h-[88px] items-end gap-3">
            <div v-for="y in data?.years ?? []" :key="y.year" class="flex flex-1 flex-col items-center gap-1.5">
              <span class="font-mono text-[10px] text-ink-3">{{ y.count }}</span>
              <div class="w-full rounded-t-[3px] bg-viridian/80 transition-all duration-700" :style="{ height: `${(y.count / yearMax) * 56}px` }" />
              <span class="font-mono text-[10px] text-ink-4">{{ y.year }}</span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- quick actions -->
    <section class="grid grid-cols-2 gap-px overflow-hidden border-b border-rule bg-rule lg:grid-cols-4">
      <button
        v-for="(a, i) in actions"
        :key="a.demo"
        class="group flex flex-col items-start bg-paper px-6 py-6 text-left transition-colors hover:bg-card"
        :data-demo="a.demo"
        @click="act(a)"
      >
        <div class="flex w-full items-center justify-between">
          <span class="font-mono text-[10px] text-ink-4">0{{ i + 1 }}</span>
          <ArrowUpRight :size="15" class="text-ink-4 transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-vermilion" />
        </div>
        <component :is="a.icon" :size="22" :stroke-width="1.4" class="mt-4 text-viridian" />
        <div class="mt-3 font-display text-[19px] font-[540] text-ink">{{ a.title }}</div>
        <div class="mt-1 text-[12.5px] leading-relaxed text-ink-3">{{ a.body }}</div>
      </button>
    </section>

    <div v-if="error" class="mt-8 rounded-xl border border-vermilion/30 bg-vermilion-soft/40 p-4 text-[13px] text-vermilion">{{ error }}</div>

    <section class="mt-10 grid grid-cols-12 gap-10">
      <!-- recent papers -->
      <div class="col-span-12 lg:col-span-7">
        <div class="flex items-baseline justify-between border-b border-ink/80 pb-2">
          <h2 class="font-display text-[24px] font-[540]">最近入库</h2>
          <RouterLink to="/library" class="text-[12.5px] text-ink-3 hover:text-viridian">全部文献 →</RouterLink>
        </div>
        <div v-if="!data" class="mt-4 space-y-3">
          <div v-for="i in 4" :key="i" class="skeleton h-20" />
        </div>
        <ol v-else>
          <li
            v-for="(p, i) in data.recentPapers"
            :key="p.id"
            class="group grid animate-rise cursor-pointer grid-cols-[42px_1fr_auto] gap-4 border-b border-rule-2 py-4"
            :style="{ animationDelay: `${i * 50}ms` }"
            data-demo="home-recent-paper"
            @click="router.push(`/reader/${p.id}`)"
          >
            <span class="font-display text-[26px] italic leading-none text-ink-4">{{ String(i + 1).padStart(2, '0') }}</span>
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <span class="chip chip-viridian !py-0 font-semibold">{{ p.shortName ?? 'Paper' }}</span>
                <span class="font-mono text-[10.5px] text-ink-4">{{ p.year }} · {{ p.pageCount }} 页</span>
              </div>
              <div class="mt-1.5 truncate font-display text-[17px] text-ink group-hover:text-viridian">{{ p.title }}</div>
              <div class="mt-0.5 line-clamp-1 text-[13px] text-ink-3">{{ p.tldr }}</div>
            </div>
            <BookOpen :size="16" class="mt-1 text-ink-4 transition-colors group-hover:text-viridian" />
          </li>
        </ol>
      </div>

      <!-- activity -->
      <aside class="col-span-12 lg:col-span-5">
        <div class="flex items-baseline justify-between border-b border-ink/80 pb-2">
          <h2 class="font-display text-[24px] font-[540]">研究动态</h2>
          <span class="font-mono text-[10.5px] uppercase tracking-[0.16em] text-ink-4">Activity</span>
        </div>
        <ol class="relative mt-3" data-demo="home-activity">
          <span class="absolute bottom-2 left-[13px] top-2 w-px bg-rule" />
          <li
            v-for="(a, i) in data?.activity.slice(0, 9) ?? []"
            :key="a.id"
            class="relative flex animate-rise cursor-pointer gap-3.5 rounded-lg py-2.5 pr-2 transition-colors hover:bg-card/60"
            :style="{ animationDelay: `${i * 40}ms` }"
            @click="openActivity(a)"
          >
            <span class="relative z-10 flex h-[27px] w-[27px] shrink-0 items-center justify-center rounded-full border border-rule bg-paper text-viridian">
              <component :is="activityIcon[a.kind] ?? FileText" :size="13" />
            </span>
            <div class="min-w-0 flex-1">
              <div class="line-clamp-1 text-[13.5px] text-ink">{{ a.title }}</div>
              <div class="mt-0.5 flex gap-2 text-[11.5px] text-ink-4">
                <span class="truncate">{{ a.detail }}</span>
                <span class="ml-auto shrink-0 font-mono">{{ timeAgo(a.createdAt) }}</span>
              </div>
            </div>
          </li>
        </ol>
      </aside>
    </section>

    <ImportDialog :open="importOpen" @close="closeImport" />
  </div>
</template>
