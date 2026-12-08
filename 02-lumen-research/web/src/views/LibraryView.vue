<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Library, Plus, Search, Trash } from '@lucide/vue'
import PageHeader from '@/components/PageHeader.vue'
import PaperCard from '@/components/PaperCard.vue'
import PipelineSteps from '@/components/PipelineSteps.vue'
import ImportDialog from '@/components/ImportDialog.vue'
import EmptyState from '@/components/EmptyState.vue'
import Modal from '@/components/Modal.vue'
import { useLibrary } from '@/stores/library'
import { useToast } from '@/stores/toast'
import type { Paper } from '@/lib/types'

const library = useLibrary()
const toast = useToast()
const router = useRouter()
const filter = ref('')
const tag = ref<string | null>(null)
const importOpen = ref(false)
const confirm = ref<Paper | null>(null)
const removing = ref(false)
const sort = ref<'recent' | 'year'>('recent')

const allTags = computed(() => {
  const counts = new Map<string, number>()
  library.papers.forEach((p) => p.tags.forEach((t) => counts.set(t, (counts.get(t) ?? 0) + 1)))
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)
})

const visible = computed(() => {
  const q = filter.value.trim().toLowerCase()
  let list = library.papers.filter((p) => {
    if (tag.value && !p.tags.includes(tag.value)) return false
    if (!q) return true
    const hay = [p.title, p.shortName ?? '', p.tldr ?? '', p.arxivId ?? '', ...p.authors, ...p.tags, ...p.concepts.map((c) => `${c.name} ${c.nameZh ?? ''}`)]
      .join(' ')
      .toLowerCase()
    return hay.includes(q)
  })
  if (sort.value === 'year') list = [...list].sort((a, b) => (b.year ?? 0) - (a.year ?? 0))
  return list
})

const totals = computed(() => ({
  pages: library.papers.reduce((s, p) => s + p.pageCount, 0),
  chunks: library.papers.reduce((s, p) => s + p.chunkCount, 0),
}))

function ask(p: Paper) {
  const q = `请用中文概括《${p.shortName ?? p.title}》的核心贡献、方法与主要实验结论。`
  void router.push({ path: '/agent', query: { q, send: '1' } })
}

async function doRemove() {
  if (!confirm.value) return
  removing.value = true
  try {
    const title = confirm.value.title
    await library.remove(confirm.value.id)
    toast.success('已从文献库移除', title)
    confirm.value = null
  } catch (e) {
    toast.error('删除失败', (e as Error).message)
  } finally {
    removing.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-[1320px] px-10 pb-16 pt-9">
    <PageHeader kicker="Library · 文献库" title="你的私人文献馆" :subtitle="`${library.papers.length} 篇论文 · ${totals.pages} 页 · ${totals.chunks} 个向量片段，全部在本地索引，供研究助理检索与引用。`">
      <button class="btn btn-primary" data-demo="import-open" @click="importOpen = true"><Plus :size="15" />导入论文</button>
    </PageHeader>

    <!-- active imports -->
    <TransitionGroup name="list" tag="div" class="mt-6 space-y-3 empty:hidden">
      <PipelineSteps v-for="job in library.jobs" :key="job.id" :job="job" @dismiss="library.dismissJob(job.id)" />
    </TransitionGroup>

    <!-- filters -->
    <div class="mt-6 flex flex-wrap items-center gap-3">
      <label class="relative flex w-[320px] items-center">
        <Search :size="15" class="pointer-events-none absolute left-3 text-ink-4" />
        <input v-model="filter" class="field !pl-9" placeholder="按标题、作者、概念筛选…" data-demo="library-filter" />
      </label>
      <div class="flex flex-wrap gap-1.5">
        <button class="chip" :class="tag === null ? 'chip-viridian' : 'hover:text-ink'" @click="tag = null">全部</button>
        <button
          v-for="[t, n] in allTags"
          :key="t"
          class="chip"
          :class="tag === t ? 'chip-viridian' : 'hover:text-ink'"
          data-demo="library-tag"
          @click="tag = tag === t ? null : t"
        >
          {{ t }}<span class="font-mono text-[10px] opacity-60">{{ n }}</span>
        </button>
      </div>
      <div class="ml-auto flex items-center gap-1 text-[12.5px] text-ink-3">
        排序
        <button class="rounded-md px-2 py-1" :class="sort === 'recent' ? 'bg-card text-ink' : 'hover:text-ink'" @click="sort = 'recent'">最近入库</button>
        <button class="rounded-md px-2 py-1" :class="sort === 'year' ? 'bg-card text-ink' : 'hover:text-ink'" @click="sort = 'year'">发表年份</button>
      </div>
    </div>

    <div v-if="!library.loaded" class="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
      <div v-for="i in 6" :key="i" class="skeleton h-[290px]" />
    </div>
    <TransitionGroup v-else-if="visible.length" name="list" tag="div" class="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3" data-demo="paper-grid">
      <PaperCard
        v-for="(p, i) in visible"
        :key="p.id"
        :paper="p"
        :index="library.papers.indexOf(p)"
        :style="{ animationDelay: `${i * 40}ms` }"
        class="animate-rise"
        @read="router.push(`/reader/${p.id}`)"
        @ask="ask(p)"
        @remove="confirm = p"
      />
    </TransitionGroup>
    <EmptyState
      v-else
      :icon="Library"
      :title="library.papers.length ? '没有匹配的论文' : '文献库还是空的'"
      :body="library.papers.length ? '换个关键词试试，或清除标签筛选。' : '从 arXiv 检索或上传 PDF，开始建立你的研究文献库。'"
    >
      <button v-if="!library.papers.length" class="btn btn-primary" @click="importOpen = true"><Plus :size="15" />导入第一篇论文</button>
      <button v-else class="btn btn-ghost" @click="(filter = ''), (tag = null)">清除筛选</button>
    </EmptyState>

    <ImportDialog :open="importOpen" @close="importOpen = false" />

    <Modal :open="!!confirm" kicker="Remove · 移除论文" title="确认从文献库移除？" width="520px" @close="confirm = null">
      <p class="text-[14px] leading-relaxed text-ink-2">
        《{{ confirm?.title }}》的 PDF、{{ confirm?.chunkCount }} 个向量片段与概念将被删除。笔记中的引用会保留文字但失去链接。
      </p>
      <div class="mt-6 flex justify-end gap-2">
        <button class="btn btn-ghost" @click="confirm = null">取消</button>
        <button class="btn !bg-vermilion !text-paper hover:!bg-vermilion-2" :disabled="removing" data-demo="confirm-remove" @click="doRemove">
          <Trash :size="14" />确认移除
        </button>
      </div>
    </Modal>
  </div>
</template>
