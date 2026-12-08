<script setup lang="ts">
import { computed, ref } from 'vue'
import { Copy, Quote } from '@lucide/vue'
import AgentTrace from './AgentTrace.vue'
import MarkdownView from './MarkdownView.vue'
import CitationPopover from './CitationPopover.vue'
import type { Citation } from '@/lib/types'
import type { UiMessage } from '@/stores/chat'
import { clock, seconds } from '@/lib/format'
import { useToast } from '@/stores/toast'

const props = defineProps<{ message: UiMessage; selected?: boolean; activeCite?: number | null }>()
const emit = defineEmits<{ 'open-citation': [c: Citation]; select: [] }>()

const toast = useToast()
const hover = ref<{ c: Citation; el: HTMLElement } | null>(null)
const available = computed(() => props.message.citations.map((c) => c.n))
const streaming = computed(() => props.message.phase === 'answering')
const used = computed(() => {
  const ns = new Set<number>()
  for (const m of props.message.content.matchAll(/\[(\d{1,2}(?:\s*[,，、]\s*\d{1,2})*)\]/g)) {
    m[1].split(/[,，、]/).forEach((s) => ns.add(Number(s.trim())))
  }
  return ns
})

function enter(n: number, el: HTMLElement) {
  const c = props.message.citations.find((x) => x.n === n)
  if (c) hover.value = { c, el }
}
function click(n: number) {
  const c = props.message.citations.find((x) => x.n === n)
  hover.value = null
  if (c) emit('open-citation', c)
}
async function copy() {
  await navigator.clipboard.writeText(props.message.content)
  toast.success('已复制回答')
}
</script>

<template>
  <div v-if="message.role === 'user'" class="flex justify-end animate-rise">
    <div class="max-w-[78%] rounded-2xl rounded-br-md border border-rule bg-paper-3/70 px-4 py-2.5 text-[15px] leading-relaxed text-ink">
      {{ message.content }}
    </div>
  </div>

  <div v-else class="group flex gap-3.5 animate-rise" :data-demo="message.phase === 'done' ? 'answer-done' : 'answer-live'">
    <div class="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-viridian font-display text-[15px] italic text-paper shadow-[0_4px_12px_-6px_rgba(15,92,77,0.7)]">L</div>
    <div class="min-w-0 flex-1 space-y-3" @click="emit('select')">
      <AgentTrace
        v-if="message.trace.length || message.phase === 'thinking'"
        :trace="message.trace"
        :phase="message.phase"
        :elapsed-ms="message.elapsedMs"
        :started-at="message.startedAt"
        :default-open="message.phase !== 'done' || selected"
      />
      <div v-if="message.content" data-demo="answer">
        <MarkdownView
          :source="message.content"
          :available="available"
          :streaming="streaming"
          :active-cite="activeCite"
          @cite-enter="enter"
          @cite-leave="hover = null"
          @cite-click="click"
        />
      </div>
      <div v-if="message.phase === 'done' && message.content" class="flex items-center gap-3 pt-0.5 text-[11.5px] text-ink-4">
        <span class="font-mono">{{ clock(message.createdAt) }}</span>
        <span v-if="message.elapsedMs" class="font-mono">用时 {{ seconds(message.elapsedMs) }}</span>
        <button v-if="message.citations.length" class="flex items-center gap-1 hover:text-vermilion" :class="selected ? 'text-vermilion' : ''" data-demo="show-sources">
          <Quote :size="12" />引用 {{ used.size }} / 检索 {{ message.citations.length }}
        </button>
        <button class="flex items-center gap-1 opacity-0 transition-opacity hover:text-ink group-hover:opacity-100" @click.stop="copy"><Copy :size="12" />复制</button>
      </div>
    </div>
    <CitationPopover :citation="hover?.c ?? null" :anchor="hover?.el ?? null" />
  </div>
</template>
