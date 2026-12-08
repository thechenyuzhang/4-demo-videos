<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { BookOpen, House, Library, MessagesSquare, Network, NotebookPen, ScrollText } from '@lucide/vue'
import { useHealth } from '@/stores/health'
import { useLibrary } from '@/stores/library'
import { roman } from '@/lib/format'

const route = useRoute()
const health = useHealth()
const library = useLibrary()

const items = [
  { to: '/', name: 'home', label: '首页', en: 'Overview', icon: House, demo: 'nav-home' },
  { to: '/library', name: 'library', label: '文献库', en: 'Library', icon: Library, demo: 'nav-library' },
  { to: '/agent', name: 'agent', label: '研究助理', en: 'Agent', icon: MessagesSquare, demo: 'nav-agent' },
  { to: '/reader', name: 'reader', label: '论文阅读', en: 'Reader', icon: BookOpen, demo: 'nav-reader' },
  { to: '/review', name: 'review', label: '综述生成', en: 'Review', icon: ScrollText, demo: 'nav-review' },
  { to: '/graph', name: 'graph', label: '知识图谱', en: 'Graph', icon: Network, demo: 'nav-graph' },
  { to: '/notes', name: 'notes', label: '研究笔记', en: 'Notebook', icon: NotebookPen, demo: 'nav-notes' },
]

const online = computed(() => health.backend === 'up' && health.info?.ollama)
const model = computed(() => health.info?.chatModel ?? 'qwen3:4b-instruct-8k')
</script>

<template>
  <aside class="sticky top-0 flex h-screen w-[228px] shrink-0 flex-col border-r border-rule bg-paper-2/45 backdrop-blur-[1px]">
    <RouterLink to="/" class="group block px-6 pb-5 pt-7" data-demo="brand">
      <div class="flex items-end gap-2">
        <span class="font-display text-[34px] font-[560] leading-none tracking-tight text-ink">求索</span>
        <span class="mb-[3px] h-2 w-2 rounded-full bg-vermilion transition-transform duration-500 group-hover:scale-125" />
      </div>
      <div class="font-display text-[23px] italic leading-tight text-viridian">Lumen</div>
      <div class="label-caps mt-3 !text-[9.5px]">AI Research Agent · Est. 2026</div>
    </RouterLink>

    <div class="mx-6 border-t border-rule" />

    <nav class="mt-4 flex-1 space-y-0.5 px-3">
      <RouterLink
        v-for="(item, i) in items"
        :key="item.name"
        :to="item.to"
        :data-demo="item.demo"
        class="group relative flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors"
        :class="route.name === item.name ? 'bg-card/80 text-ink shadow-[0_1px_0_rgba(27,26,23,0.04)]' : 'text-ink-3 hover:bg-card/50 hover:text-ink'"
      >
        <span
          class="absolute left-0 top-1/2 h-5 w-[2px] -translate-y-1/2 rounded-full bg-vermilion transition-opacity"
          :class="route.name === item.name ? 'opacity-100' : 'opacity-0'"
        />
        <span class="w-5 font-mono text-[10px] text-ink-4">{{ roman(i + 1) }}</span>
        <component :is="item.icon" :size="16" :stroke-width="1.6" />
        <span class="whitespace-nowrap text-[14px] font-medium">{{ item.label }}</span>
        <span class="smallcaps absolute right-3 font-display text-[13px] italic text-ink-4 opacity-0 transition-opacity group-hover:opacity-100">{{ item.en }}</span>
      </RouterLink>
    </nav>

    <div class="m-4 rounded-xl border border-rule-2 bg-card/70 p-3.5">
      <div class="flex items-center gap-2">
        <span class="relative flex h-2 w-2">
          <span v-if="online" class="absolute inline-flex h-full w-full animate-ping rounded-full bg-viridian-3 opacity-50" />
          <span class="relative inline-flex h-2 w-2 rounded-full" :class="online ? 'bg-viridian' : 'bg-vermilion'" />
        </span>
        <span class="text-[12px] font-medium text-ink-2">{{ online ? '本地模型在线' : health.backend === 'down' ? '后端未连接' : 'Ollama 未连接' }}</span>
      </div>
      <div class="mt-2 font-mono text-[10.5px] leading-relaxed text-ink-3">
        <div>{{ model }}</div>
        <div>{{ health.info?.embedModel ?? 'qwen3-embedding:0.6b' }}</div>
      </div>
      <div class="mt-2.5 flex items-center justify-between border-t border-rule-2 pt-2.5 text-[11px] text-ink-3">
        <span>{{ library.papers.length }} 篇论文</span>
        <span>{{ health.info?.chunks ?? 0 }} 个片段</span>
      </div>
    </div>
  </aside>
</template>
