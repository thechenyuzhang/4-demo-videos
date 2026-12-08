<script setup lang="ts">
import { computed } from 'vue'
import { Quote } from '@lucide/vue'
import type { Citation } from '@/lib/types'

const props = defineProps<{ citations: Citation[]; usedText?: string; active?: number | null }>()
defineEmits<{ open: [c: Citation] }>()

const used = computed(() => {
  const ns = new Set<number>()
  for (const m of (props.usedText ?? '').matchAll(/\[(\d{1,2}(?:\s*[,，、]\s*\d{1,2})*)\]/g)) {
    m[1].split(/[,，、]/).forEach((s) => ns.add(Number(s.trim())))
  }
  return ns
})
const sorted = computed(() =>
  [...props.citations].sort((a, b) => Number(used.value.has(b.n)) - Number(used.value.has(a.n)) || a.n - b.n),
)
</script>

<template>
  <div class="space-y-2.5" data-demo="sources-panel">
    <TransitionGroup name="list">
      <button
        v-for="c in sorted"
        :key="c.n"
        class="block w-full rounded-xl border p-3.5 text-left transition-all hover:-translate-y-px hover:border-rule hover:bg-card"
        :class="active === c.n ? 'border-vermilion/40 bg-vermilion-soft/40' : 'border-rule-2 bg-card/60'"
        data-demo="source-item"
        :data-cite="c.n"
        @click="$emit('open', c)"
      >
        <div class="flex items-center gap-2">
          <span class="cite !m-0 !align-middle" :class="used.has(c.n) ? '' : 'missing'">{{ c.n }}</span>
          <span class="truncate text-[12.5px] font-semibold text-ink">{{ c.shortName || c.paperTitle }}</span>
          <span class="ml-auto shrink-0 font-mono text-[10.5px] text-ink-4">p.{{ c.page }} · {{ c.score.toFixed(2) }}</span>
        </div>
        <div class="mt-0.5 truncate font-display text-[12.5px] italic text-ink-3">{{ c.paperTitle }}</div>
        <p class="mt-2 line-clamp-3 font-display text-[13px] leading-relaxed text-ink-2">{{ c.text }}</p>
        <div class="mt-1.5 text-[10.5px]" :class="used.has(c.n) ? 'text-vermilion' : 'text-ink-4'">{{ used.has(c.n) ? '已在回答中引用' : '检索到 · 未引用' }}</div>
      </button>
    </TransitionGroup>
    <div v-if="!citations.length" class="flex flex-col items-center py-12 text-center text-ink-4">
      <Quote :size="20" :stroke-width="1.4" />
      <p class="mt-2 text-[12.5px]">提问后，检索到的原文片段会出现在这里</p>
    </div>
  </div>
</template>
