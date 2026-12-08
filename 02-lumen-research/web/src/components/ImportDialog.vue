<script setup lang="ts">
import { ref } from 'vue'
import { Check, FileUp, Hash, LoaderCircle, Plus, Search, Telescope } from '@lucide/vue'
import Modal from './Modal.vue'
import { api } from '@/lib/api'
import type { ArxivHit } from '@/lib/types'
import { authorsShort } from '@/lib/format'
import { useLibrary } from '@/stores/library'
import { useToast } from '@/stores/toast'

defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()

const library = useLibrary()
const toast = useToast()
const tab = ref<'search' | 'id' | 'upload'>('search')
const query = ref('')
const searching = ref(false)
const results = ref<ArxivHit[]>([])
const searched = ref(false)
const idInput = ref('')
const importing = ref<string | null>(null)
const dragging = ref(false)

async function search() {
  if (!query.value.trim() || searching.value) return
  searching.value = true
  try {
    results.value = await api.searchArxiv(query.value.trim(), 8)
    searched.value = true
  } catch (e) {
    toast.error('arXiv 检索失败', (e as Error).message)
  } finally {
    searching.value = false
  }
}

async function importRef(ref: string) {
  importing.value = ref
  try {
    await library.importArxiv(ref)
    toast.info('已加入导入队列', '下载 → 解析 → 切块 → 向量化 → 入库')
    const hit = results.value.find((r) => r.arxivId === ref)
    if (hit) hit.inLibrary = true
    emit('close')
  } catch (e) {
    toast.error('无法导入', (e as Error).message)
  } finally {
    importing.value = null
  }
}

async function onFiles(files: FileList | null) {
  const file = files?.[0]
  if (!file) return
  try {
    await library.upload(file)
    toast.info('PDF 已上传', '正在解析并识别元数据…')
    emit('close')
  } catch (e) {
    toast.error('上传失败', (e as Error).message)
  }
}

const tabs = [
  { key: 'search', label: 'arXiv 检索', icon: Telescope },
  { key: 'id', label: 'arXiv ID / 链接', icon: Hash },
  { key: 'upload', label: '上传 PDF', icon: FileUp },
] as const
</script>

<template>
  <Modal :open="open" kicker="Import · 导入论文" title="把论文加入你的文献库" width="760px" @close="emit('close')">
    <div class="flex gap-1 rounded-full border border-rule bg-paper-2/70 p-1">
      <button
        v-for="t in tabs"
        :key="t.key"
        class="flex flex-1 items-center justify-center gap-2 rounded-full px-3 py-1.5 text-[13px] transition-all"
        :class="tab === t.key ? 'bg-card text-ink shadow-[0_1px_2px_rgba(27,26,23,0.08)]' : 'text-ink-3 hover:text-ink'"
        :data-demo="`import-tab-${t.key}`"
        @click="tab = t.key"
      >
        <component :is="t.icon" :size="14" />{{ t.label }}
      </button>
    </div>

    <div v-if="tab === 'search'" class="mt-5">
      <form class="flex gap-2" @submit.prevent="search">
        <div class="relative flex-1">
          <Search :size="15" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-4" />
          <input v-model="query" class="field !pl-9" placeholder="例如：self-consistency chain of thought" data-demo="arxiv-query" autofocus />
        </div>
        <button class="btn btn-primary" :disabled="searching || !query.trim()" data-demo="arxiv-search">
          <LoaderCircle v-if="searching" :size="15" class="animate-spin" />检索 arXiv
        </button>
      </form>
      <p class="mt-2 text-[11.5px] text-ink-4">实时调用 export.arxiv.org 公共接口，遵守 3 秒请求间隔。</p>

      <div class="mt-4 max-h-[48vh] space-y-2 overflow-y-auto pr-1">
        <template v-if="searching">
          <div v-for="i in 4" :key="i" class="rounded-xl border border-rule-2 p-4">
            <div class="skeleton h-4 w-3/4" />
            <div class="skeleton mt-2 h-3 w-1/3" />
            <div class="skeleton mt-3 h-3 w-full" />
          </div>
        </template>
        <TransitionGroup v-else name="list">
          <div
            v-for="(r, i) in results"
            :key="r.arxivId"
            class="group rounded-xl border border-rule-2 bg-card/60 p-4 transition-colors hover:border-rule hover:bg-card"
            :style="{ transitionDelay: `${i * 30}ms` }"
            data-demo="arxiv-result"
          >
            <div class="flex items-start gap-4">
              <div class="min-w-0 flex-1">
                <div class="font-display text-[16.5px] leading-snug text-ink">{{ r.title }}</div>
                <div class="mt-1 text-[12px] text-ink-3">
                  {{ authorsShort(r.authors, 3) }} · <span class="font-mono">{{ r.year }}</span> ·
                  <span class="font-mono">{{ r.arxivId }}</span>
                  <span v-for="c in r.categories.slice(0, 2)" :key="c" class="ml-1.5 font-mono text-[10.5px] text-ink-4">{{ c }}</span>
                </div>
                <p class="mt-1.5 line-clamp-2 text-[12.5px] leading-relaxed text-ink-3">{{ r.summary }}</p>
              </div>
              <span v-if="r.inLibrary" class="chip chip-viridian mt-1 shrink-0"><Check :size="12" />已在库中</span>
              <button v-else class="btn btn-ghost mt-0.5 shrink-0 !py-1.5" :disabled="importing === r.arxivId" data-demo="arxiv-import" @click="importRef(r.arxivId)">
                <LoaderCircle v-if="importing === r.arxivId" :size="14" class="animate-spin" /><Plus v-else :size="14" />导入
              </button>
            </div>
          </div>
        </TransitionGroup>
        <p v-if="searched && !searching && !results.length" class="py-8 text-center text-[13px] text-ink-3">没有找到匹配的论文，换个关键词试试。</p>
      </div>
    </div>

    <div v-else-if="tab === 'id'" class="mt-5">
      <form class="flex gap-2" @submit.prevent="idInput.trim() && importRef(idInput.trim())">
        <input v-model="idInput" class="field font-mono" placeholder="2203.11171 或 https://arxiv.org/abs/2203.11171" data-demo="import-id-input" />
        <button class="btn btn-primary" :disabled="!idInput.trim() || !!importing" data-demo="import-id-submit">
          <LoaderCircle v-if="importing" :size="15" class="animate-spin" />导入
        </button>
      </form>
      <p class="mt-3 text-[12.5px] leading-relaxed text-ink-3">支持新旧两种 arXiv 编号格式、abs / pdf 链接。导入流程：下载 PDF → PDFBox 解析 → 按 token 切块（保留页码）→ qwen3-embedding 向量化 → 入库并抽取关键概念。</p>
    </div>

    <div v-else class="mt-5">
      <label
        class="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors"
        :class="dragging ? 'border-viridian bg-viridian-soft/50' : 'border-rule hover:border-ink-4 hover:bg-card/50'"
        @dragover.prevent="dragging = true"
        @dragleave.prevent="dragging = false"
        @drop.prevent="dragging = false; onFiles($event.dataTransfer?.files ?? null)"
      >
        <FileUp :size="26" :stroke-width="1.4" class="text-ink-3" />
        <span class="mt-3 font-display text-[18px]">拖拽 PDF 到这里，或点击选择文件</span>
        <span class="mt-1 text-[12px] text-ink-4">本地模型会自动识别标题、作者、年份与摘要 · 上限 80 MB</span>
        <input type="file" accept="application/pdf" class="hidden" data-demo="upload-input" @change="onFiles(($event.target as HTMLInputElement).files)" />
      </label>
    </div>
  </Modal>
</template>
