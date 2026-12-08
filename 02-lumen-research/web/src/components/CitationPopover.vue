<script setup lang="ts">
import { computed } from 'vue'
import { Quote } from '@lucide/vue'
import type { Citation } from '@/lib/types'

const props = defineProps<{ citation: Citation | null; anchor: HTMLElement | null }>()

const style = computed(() => {
  if (!props.anchor) return {}
  const r = props.anchor.getBoundingClientRect()
  const width = 380
  const left = Math.min(Math.max(12, r.left + r.width / 2 - width / 2), window.innerWidth - width - 12)
  const below = r.top < 300
  return below
    ? { left: `${left}px`, top: `${r.bottom + 10}px`, width: `${width}px` }
    : { left: `${left}px`, bottom: `${window.innerHeight - r.top + 10}px`, width: `${width}px` }
})

const snippet = computed(() => {
  const t = (props.citation?.text ?? '').replace(/\s+/g, ' ').trim()
  return t.length > 460 ? `${t.slice(0, 460)}…` : t
})
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="citation && anchor" class="pointer-events-none fixed z-[90]" :style="style" data-demo="cite-popover">
        <div class="rounded-xl border border-rule bg-card/97 p-4 shadow-[var(--shadow-lift)] backdrop-blur">
          <div class="flex items-center gap-2">
            <span class="cite !m-0 !align-middle">{{ citation.n }}</span>
            <span class="truncate text-[12.5px] font-semibold text-ink">{{ citation.shortName || citation.paperTitle }}</span>
            <span class="ml-auto shrink-0 font-mono text-[11px] text-ink-3">p.{{ citation.page }}</span>
          </div>
          <div class="mt-1 truncate font-display text-[13px] italic text-ink-3">{{ citation.paperTitle }}</div>
          <div class="relative mt-2.5 border-l-2 border-vermilion/50 pl-3">
            <Quote :size="12" class="absolute -left-[7px] -top-1 bg-card text-vermilion" />
            <p class="font-display text-[13.5px] leading-relaxed text-ink-2">{{ snippet }}</p>
          </div>
          <div class="mt-2.5 flex items-center justify-between text-[11px] text-ink-4">
            <span>相似度 {{ citation.score.toFixed(2) }}</span>
            <span>点击在阅读器中定位原文 →</span>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
