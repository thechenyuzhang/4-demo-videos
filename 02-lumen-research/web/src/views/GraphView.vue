<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { BookOpen, LoaderCircle, Maximize, MessagesSquare, Network, X, ZoomIn, ZoomOut } from '@lucide/vue'
import GraphCanvas from '@/components/GraphCanvas.vue'
import EmptyState from '@/components/EmptyState.vue'
import { api } from '@/lib/api'
import type { GraphEdge, GraphNode } from '@/lib/types'

const router = useRouter()
const nodes = ref<GraphNode[]>([])
const edges = ref<GraphEdge[]>([])
const loading = ref(true)
const error = ref<string | null>(null)
const showConcepts = ref(true)
const showSimilar = ref(true)
const selected = ref<GraphNode | null>(null)
const canvas = ref<InstanceType<typeof GraphCanvas> | null>(null)

onMounted(async () => {
  try {
    const g = await api.graph()
    nodes.value = g.nodes
    edges.value = g.edges
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
})

const counts = computed(() => ({
  papers: nodes.value.filter((n) => n.type === 'paper').length,
  concepts: nodes.value.filter((n) => n.type === 'concept').length,
  shared: nodes.value.filter((n) => n.type === 'concept' && ((n.data.papers as unknown[])?.length ?? 0) > 1).length,
  similar: edges.value.filter((e) => e.type === 'similar').length,
}))

const byId = computed(() => new Map(nodes.value.map((n) => [n.id, n])))

const related = computed(() => {
  const s = selected.value
  if (!s) return { similar: [] as { node: GraphNode; weight: number }[], concepts: [] as GraphNode[], papers: [] as GraphNode[] }
  const similar: { node: GraphNode; weight: number }[] = []
  const concepts: GraphNode[] = []
  const papers: GraphNode[] = []
  for (const e of edges.value) {
    if (e.source !== s.id && e.target !== s.id) continue
    const other = byId.value.get(e.source === s.id ? e.target : e.source)
    if (!other) continue
    if (e.type === 'similar') similar.push({ node: other, weight: e.weight })
    else if (other.type === 'concept') concepts.push(other)
    else papers.push(other)
  }
  similar.sort((a, b) => b.weight - a.weight)
  concepts.sort((a, b) => b.size - a.size)
  return { similar, concepts, papers }
})

function pick(n: GraphNode) {
  selected.value = n
  canvas.value?.focusNode(n.id, 400)
}

function ask(n: GraphNode) {
  const q = n.type === 'paper'
    ? `请介绍《${n.label}》的核心思想，并说明它与文献库中其他论文的联系。`
    : `文献库中哪些论文涉及「${n.label}（${n.sub}）」？它们分别是如何使用这一概念的？`
  void router.push({ path: '/agent', query: { q, send: '1' } })
}
</script>

<template>
  <div class="relative h-[calc(100vh-var(--banner-h,0px))] overflow-hidden">
    <div v-if="loading" class="flex h-full items-center justify-center gap-2 text-ink-3"><LoaderCircle :size="18" class="animate-spin text-viridian" />正在构建知识图谱…</div>
    <div v-else-if="error" class="flex h-full items-center justify-center text-vermilion">{{ error }}</div>
    <EmptyState v-else-if="!nodes.length" class="h-full" :icon="Network" title="图谱还是空的" body="导入论文后，助理会抽取关键概念并在这里连成网络。" />
    <GraphCanvas
      v-else
      ref="canvas"
      :nodes="nodes"
      :edges="edges"
      :show-concepts="showConcepts"
      :show-similar="showSimilar"
      :selected-id="selected?.id ?? null"
      @select="(n) => (selected = n)"
    />

    <!-- title overlay -->
    <div class="pointer-events-none absolute left-10 top-8 max-w-md animate-rise">
      <div class="label-caps flex items-center gap-2"><span class="h-px w-6 bg-vermilion" />Knowledge Graph · 知识图谱</div>
      <h1 class="mt-2 font-display text-[38px] font-[520] leading-[1.05]">论文与概念的星图</h1>
      <p class="mt-2 text-[13px] leading-relaxed text-ink-3">
        {{ counts.papers }} 篇论文 · {{ counts.concepts }} 个大模型抽取的概念 · {{ counts.shared }} 个跨论文共享概念 · {{ counts.similar }} 条语义相似边
      </p>
    </div>

    <!-- toolbar -->
    <div class="absolute left-10 top-[156px] flex items-center gap-2">
      <button
        class="chip !px-3 !py-1.5 !text-[12px]"
        :class="showConcepts ? 'chip-viridian' : ''"
        data-demo="graph-toggle-concepts"
        @click="showConcepts = !showConcepts"
      >
        <span class="h-2 w-2 rounded-full border border-vermilion bg-card" />概念节点
      </button>
      <button class="chip !px-3 !py-1.5 !text-[12px]" :class="showSimilar ? 'chip-viridian' : ''" data-demo="graph-toggle-similar" @click="showSimilar = !showSimilar">
        <span class="h-px w-3 border-t border-dashed border-viridian" />语义相似
      </button>
    </div>

    <!-- zoom controls + legend -->
    <div class="absolute bottom-8 left-10 flex items-end gap-4">
      <div class="flex flex-col overflow-hidden rounded-xl border border-rule bg-card/90 shadow-[var(--shadow-paper)]">
        <button class="p-2 text-ink-2 hover:bg-paper-2" title="放大" data-demo="graph-zoom-in" @click="canvas?.zoomBy(1.3)"><ZoomIn :size="15" /></button>
        <button class="border-t border-rule-2 p-2 text-ink-2 hover:bg-paper-2" title="缩小" data-demo="graph-zoom-out" @click="canvas?.zoomBy(0.77)"><ZoomOut :size="15" /></button>
        <button class="border-t border-rule-2 p-2 text-ink-2 hover:bg-paper-2" title="适应画布" data-demo="graph-fit" @click="canvas?.fitView()"><Maximize :size="15" /></button>
      </div>
      <div class="rounded-xl border border-rule bg-card/90 px-4 py-3 text-[11.5px] text-ink-2 shadow-[var(--shadow-paper)]">
        <div class="label-caps !text-[9px]">图例</div>
        <div class="mt-2 flex items-center gap-2"><span class="h-3 w-3 rounded-full bg-viridian" />论文（大小 ∝ 片段数）</div>
        <div class="mt-1 flex items-center gap-2"><span class="h-2.5 w-2.5 rounded-full border-[1.5px] border-vermilion bg-card" />概念（大小 ∝ 关联论文数）</div>
        <div class="mt-1 flex items-center gap-2"><span class="w-4 border-t border-[#B9A98C]" />论文 — 概念</div>
        <div class="mt-1 flex items-center gap-2"><span class="w-4 border-t-2 border-dashed border-viridian/70" />语义相似（向量余弦）</div>
      </div>
    </div>

    <!-- details -->
    <Transition name="slide">
      <aside v-if="selected" class="absolute bottom-6 right-6 top-6 flex w-[380px] flex-col overflow-hidden rounded-2xl border border-rule bg-paper/95 shadow-[var(--shadow-lift)] backdrop-blur" data-demo="graph-details">
        <div class="flex items-start gap-3 border-b border-rule px-6 pb-4 pt-6">
          <div class="min-w-0 flex-1">
            <div class="label-caps">{{ selected.type === 'paper' ? 'Paper · 论文' : 'Concept · 概念' }}</div>
            <h2 class="mt-1.5 font-display text-[26px] font-[540] leading-tight">{{ selected.label }}</h2>
            <div class="mt-0.5 font-display text-[14px] italic text-ink-3">{{ selected.type === 'paper' ? selected.data.title : selected.sub }}</div>
          </div>
          <button class="btn btn-quiet -mr-2 !p-1.5" @click="selected = null"><X :size="16" /></button>
        </div>

        <div class="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <template v-if="selected.type === 'paper'">
            <div class="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-ink-3">
              <span>{{ selected.data.year }}</span>
              <span>{{ (selected.data.authors as string[]).join(', ') }}</span>
              <span>{{ selected.data.chunkCount }} 片段</span>
            </div>
            <div v-if="selected.data.tldr" class="border-l-2 border-vermilion/60 pl-3">
              <div class="label-caps !text-[9.5px] !text-vermilion">TL;DR</div>
              <p class="mt-1 text-[14px] leading-relaxed text-ink-2">{{ selected.data.tldr }}</p>
            </div>
            <div class="flex flex-wrap gap-1.5">
              <span v-for="t in selected.data.tags as string[]" :key="t" class="chip">{{ t }}</span>
            </div>
          </template>

          <div v-if="related.concepts.length">
            <div class="label-caps !text-[9.5px]">关键概念</div>
            <div class="mt-2 flex flex-wrap gap-1.5">
              <button v-for="c in related.concepts" :key="c.id" class="chip hover:border-vermilion/40 hover:text-vermilion" data-demo="graph-concept-chip" @click="pick(c)">
                {{ c.label }}<span v-if="((c.data.papers as unknown[])?.length ?? 0) > 1" class="font-mono text-[10px] text-vermilion">×{{ (c.data.papers as unknown[]).length }}</span>
              </button>
            </div>
          </div>

          <div v-if="related.similar.length">
            <div class="label-caps !text-[9.5px]">语义最相近</div>
            <ul class="mt-2 space-y-1.5">
              <li v-for="s in related.similar" :key="s.node.id">
                <button class="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-card" @click="pick(s.node)">
                  <span class="text-[13px] font-semibold text-ink">{{ s.node.label }}</span>
                  <span class="truncate text-[12px] text-ink-3">{{ s.node.data.title }}</span>
                  <span class="ml-auto shrink-0 font-mono text-[11px] text-viridian">{{ s.weight.toFixed(2) }}</span>
                </button>
              </li>
            </ul>
          </div>

          <div v-if="selected.type === 'concept'">
            <div class="label-caps !text-[9.5px]">涉及该概念的论文</div>
            <ul class="mt-2 space-y-1.5">
              <li v-for="p in related.papers" :key="p.id">
                <button class="w-full rounded-lg border border-rule-2 bg-card/70 px-3 py-2 text-left hover:border-rule" @click="pick(p)">
                  <div class="flex items-center gap-2">
                    <span class="text-[13px] font-semibold">{{ p.label }}</span>
                    <span class="font-mono text-[10.5px] text-ink-4">{{ p.sub }}</span>
                  </div>
                  <div class="mt-0.5 line-clamp-1 font-display text-[12.5px] text-ink-3">{{ p.data.title }}</div>
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div class="flex gap-2 border-t border-rule px-6 py-4">
          <button v-if="selected.type === 'paper'" class="btn btn-ghost flex-1 justify-center" data-demo="graph-read" @click="router.push(`/reader/${selected.id}`)"><BookOpen :size="14" />阅读</button>
          <button class="btn btn-primary flex-1 justify-center" data-demo="graph-ask" @click="ask(selected)"><MessagesSquare :size="14" />问助理</button>
        </div>
      </aside>
    </Transition>
  </div>
</template>
