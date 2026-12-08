<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import {
  BookCopy,
  Check,
  ChevronDown,
  CloudDownload,
  FileText,
  GitCompare,
  Lightbulb,
  LoaderCircle,
  NotebookPen,
  PenLine,
  Search,
  Telescope,
  X,
} from '@lucide/vue'
import type { TraceStep } from '@/lib/types'
import type { Phase } from '@/stores/chat'
import { seconds } from '@/lib/format'

const props = defineProps<{
  trace: TraceStep[]
  phase?: Phase
  elapsedMs?: number | null
  startedAt?: number
  defaultOpen?: boolean
}>()

const open = ref(props.defaultOpen ?? true)
const expanded = ref<Set<string>>(new Set())
const now = ref(Date.now())
let timer: number | undefined

const live = computed(() => props.phase && props.phase !== 'done' && props.phase !== 'error')
watch(
  live,
  (v) => {
    if (v && !timer) timer = window.setInterval(() => (now.value = Date.now()), 100)
    if (!v && timer) {
      window.clearInterval(timer)
      timer = undefined
    }
  },
  { immediate: true },
)
onBeforeUnmount(() => timer && window.clearInterval(timer))

const toolCount = computed(() => props.trace.filter((t) => t.type === 'tool').length)
const totalMs = computed(() => (live.value && props.startedAt ? now.value - props.startedAt : props.elapsedMs ?? null))
const thinkingRow = computed(() => {
  if (props.phase !== 'thinking') return false
  const last = props.trace[props.trace.length - 1]
  return !last || !(last.type === 'thought' && last.live)
})

const icons: Record<string, unknown> = {
  search_library: Search,
  search_arxiv: Telescope,
  import_paper: CloudDownload,
  get_paper_details: FileText,
  compare_papers: GitCompare,
  save_note: NotebookPen,
  generate_bibtex: BookCopy,
}

function toggle(id: string) {
  const next = new Set(expanded.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  expanded.value = next
}

function argEntries(args: unknown): [string, string][] {
  if (!args || typeof args !== 'object') return []
  return Object.entries(args as Record<string, unknown>).map(([k, v]) => [
    k,
    Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v) : String(v),
  ])
}

function asList(preview: unknown): Record<string, unknown>[] {
  return Array.isArray(preview) ? (preview as Record<string, unknown>[]) : []
}
function asObj(preview: unknown): Record<string, unknown> {
  return preview && typeof preview === 'object' && !Array.isArray(preview) ? (preview as Record<string, unknown>) : {}
}
function elapsed(step: Extract<TraceStep, { type: 'tool' }>) {
  if (step.running && step.startedAt) return seconds(now.value - step.startedAt)
  return seconds(step.durationMs)
}
</script>

<template>
  <section class="overflow-hidden rounded-xl border border-rule-2 bg-paper-2/55" data-demo="trace">
    <button class="flex w-full items-center gap-3 px-4 py-2.5 text-left" @click="open = !open">
      <span class="label-caps !text-[10px] !text-ink-2">Research Log</span>
      <span class="text-[12px] text-ink-3">研究过程</span>
      <span v-if="live" class="flex items-center gap-1 text-viridian">
        <span class="ink-dot" /><span class="ink-dot [animation-delay:.2s]" /><span class="ink-dot [animation-delay:.4s]" />
      </span>
      <span class="ml-auto font-mono text-[11px] text-ink-3">
        {{ toolCount }} 次工具调用<template v-if="totalMs != null"> · {{ seconds(totalMs) }}</template>
      </span>
      <ChevronDown :size="15" class="text-ink-3 transition-transform duration-300" :class="open ? 'rotate-180' : ''" />
    </button>

    <div v-show="open" class="border-t border-rule-2 px-4 pb-3 pt-1">
      <ol class="relative">
        <span class="absolute bottom-3 left-[29px] top-3 w-px bg-rule" />
        <TransitionGroup name="list">
          <li v-for="(t, i) in trace" :key="t.type === 'tool' ? t.id : `${t.type}-${t.step}-${i}`" class="relative flex gap-3 py-2" data-demo="trace-step">
            <span class="w-[14px] pt-[5px] text-right font-mono text-[10px] text-ink-4">{{ String(i + 1).padStart(2, '0') }}</span>

            <!-- thought -->
            <template v-if="t.type === 'thought'">
              <span class="relative z-10 flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border border-ochre/40 bg-ochre-soft text-ochre">
                <Lightbulb :size="12" />
              </span>
              <div class="min-w-0 flex-1 pt-[2px]">
                <div class="text-[11px] font-semibold tracking-wide text-ochre">思考 · Thought</div>
                <p class="mt-0.5 font-display text-[14px] italic leading-relaxed text-ink-2">{{ t.text || '…' }}</p>
              </div>
            </template>

            <!-- tool call -->
            <template v-else-if="t.type === 'tool'">
              <span
                class="relative z-10 flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border"
                :class="t.running ? 'border-viridian bg-viridian-soft text-viridian' : t.ok === false ? 'border-vermilion/50 bg-vermilion-soft text-vermilion' : 'border-viridian/40 bg-card text-viridian'"
              >
                <component :is="icons[t.name] ?? Search" :size="12" />
              </span>
              <div class="min-w-0 flex-1">
                <button class="flex w-full items-center gap-2 text-left" @click="toggle(t.id)">
                  <span class="font-mono text-[12px] font-semibold text-ink">{{ t.name }}</span>
                  <span class="text-[12px] text-ink-3">{{ t.label }}</span>
                  <span class="ml-auto flex items-center gap-1.5 font-mono text-[11px]" :class="t.ok === false ? 'text-vermilion' : 'text-ink-3'">
                    <LoaderCircle v-if="t.running" :size="12" class="animate-spin text-viridian" />
                    <X v-else-if="t.ok === false" :size="12" />
                    <Check v-else :size="12" class="text-viridian" />
                    {{ elapsed(t) }}
                  </span>
                  <ChevronDown :size="13" class="text-ink-4 transition-transform" :class="expanded.has(t.id) ? 'rotate-180' : ''" />
                </button>
                <div class="mt-1 flex flex-wrap gap-1">
                  <span v-for="[k, v] in argEntries(t.arguments)" :key="k" class="max-w-full truncate rounded-md border border-rule-2 bg-card/80 px-1.5 py-[1px] font-mono text-[10.5px] text-ink-2">
                    <span class="text-ink-4">{{ k }}=</span>{{ v }}
                  </span>
                </div>
                <div v-if="t.progress?.length && (t.running || expanded.has(t.id))" class="mt-1.5 space-y-0.5 font-mono text-[10.5px] text-ink-3">
                  <div v-for="(p, pi) in t.running ? t.progress.slice(-3) : t.progress" :key="pi" class="flex gap-1.5"><span class="text-viridian">›</span>{{ p }}</div>
                </div>
                <div v-if="t.summary" class="mt-1 text-[12px]" :class="t.ok === false ? 'text-vermilion' : 'text-viridian'">→ {{ t.summary }}</div>

                <div v-if="expanded.has(t.id)" class="mt-2 space-y-2 rounded-lg border border-rule-2 bg-card/80 p-3">
                  <template v-if="t.name === 'search_library' || t.name === 'compare_papers'">
                    <div v-for="(row, ri) in asList(t.preview)" :key="ri" class="flex items-center gap-2 text-[12px]">
                      <span v-if="row.n" class="cite !m-0 !align-middle">{{ row.n }}</span>
                      <span class="truncate text-ink-2">{{ row.title }}</span>
                      <span v-if="row.page" class="font-mono text-[10.5px] text-ink-4">p.{{ row.page }}</span>
                      <span v-if="row.citations" class="font-mono text-[10.5px] text-ink-4">[{{ (row.citations as number[]).join(', ') }}]</span>
                      <span v-if="row.score" class="ml-auto font-mono text-[10.5px] text-ink-3">{{ Number(row.score).toFixed(2) }}</span>
                    </div>
                  </template>
                  <template v-else-if="t.name === 'search_arxiv'">
                    <div v-for="(row, ri) in asList(t.preview)" :key="ri" class="text-[12px] leading-snug">
                      <span class="font-mono text-[10.5px] text-ink-4">{{ row.arxivId }}</span>
                      <span class="ml-1.5 text-ink-2">{{ row.title }}</span>
                      <span class="ml-1 text-ink-4">· {{ row.authors }} {{ row.year }}</span>
                      <span v-if="row.inLibrary" class="chip chip-viridian ml-1 !py-0 !text-[10px]">已在库</span>
                    </div>
                  </template>
                  <pre v-else-if="t.name === 'generate_bibtex' && asObj(t.preview).bibtex" class="max-h-48 overflow-auto whitespace-pre-wrap font-mono text-[10.5px] leading-relaxed text-ink-2">{{ asObj(t.preview).bibtex }}</pre>
                  <div v-else-if="t.preview" class="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-2">
                    <span v-for="(v, k) in asObj(t.preview)" :key="k"><span class="text-ink-4">{{ k }}：</span>{{ Array.isArray(v) ? v.join('、') : v }}</span>
                  </div>
                  <details class="group">
                    <summary class="cursor-pointer list-none font-mono text-[10.5px] text-ink-4 hover:text-ink-2">▸ 工具原始输出（返回给模型的文本）</summary>
                    <pre class="mt-1.5 max-h-56 overflow-auto whitespace-pre-wrap font-mono text-[10.5px] leading-relaxed text-ink-3">{{ t.output }}</pre>
                  </details>
                </div>
              </div>
            </template>

            <!-- answer -->
            <template v-else>
              <span class="relative z-10 flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border border-ink/20 bg-card text-ink-2">
                <PenLine :size="12" />
              </span>
              <div class="flex flex-1 items-center pt-[2px] text-[12.5px] text-ink-2">
                撰写回答
                <span v-if="phase === 'answering'" class="ml-2 flex items-center gap-1 text-viridian">
                  <span class="ink-dot" /><span class="ink-dot [animation-delay:.2s]" /><span class="ink-dot [animation-delay:.4s]" />
                </span>
              </div>
            </template>
          </li>
        </TransitionGroup>
        <li v-if="thinkingRow" key="thinking" class="relative flex gap-3 py-2">
          <span class="w-[14px]" />
          <span class="relative z-10 flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border border-ochre/40 bg-ochre-soft text-ochre">
            <LoaderCircle :size="12" class="animate-spin" />
          </span>
          <div class="pt-[3px] text-[12.5px] text-ink-3">模型正在思考下一步…</div>
        </li>
      </ol>
    </div>
  </section>
</template>
