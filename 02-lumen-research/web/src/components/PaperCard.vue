<script setup lang="ts">
import { computed } from 'vue'
import { BookOpen, MessagesSquare, Trash } from '@lucide/vue'
import type { Paper } from '@/lib/types'
import { authorsShort } from '@/lib/format'

const props = defineProps<{ paper: Paper; index?: number }>()
defineEmits<{ read: []; ask: []; remove: [] }>()

const concepts = computed(() => props.paper.concepts.slice(0, 4))
</script>

<template>
  <article
    class="paper-card group relative flex flex-col overflow-hidden p-5 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]"
    data-demo="paper-card"
    :data-paper-id="paper.id"
  >
    <div class="flex items-center gap-2 text-[11.5px] text-ink-3">
      <span v-if="paper.shortName" class="chip chip-viridian font-semibold">{{ paper.shortName }}</span>
      <span class="font-mono">{{ paper.year ?? '—' }}</span>
      <span class="text-ink-4">·</span>
      <span class="font-mono">{{ paper.arxivId ? `arXiv:${paper.arxivId}` : 'PDF 上传' }}</span>
      <span v-if="index != null" class="ml-auto font-display text-[13px] italic text-ink-4">No. {{ String(index + 1).padStart(2, '0') }}</span>
    </div>

    <h3 class="mt-3 line-clamp-2 font-display text-[19.5px] font-[560] leading-[1.25] text-ink">{{ paper.title }}</h3>
    <p class="mt-1.5 line-clamp-1 text-[12.5px] text-ink-3">{{ authorsShort(paper.authors) }}</p>

    <div v-if="paper.tldr" class="mt-3.5 border-l-2 border-vermilion/60 pl-3">
      <div class="label-caps !text-[9.5px] !tracking-[0.2em] !text-vermilion">TL;DR</div>
      <p class="mt-0.5 line-clamp-2 text-[13.5px] leading-relaxed text-ink-2">{{ paper.tldr }}</p>
    </div>
    <p v-else class="mt-3.5 line-clamp-3 text-[13px] leading-relaxed text-ink-3">{{ paper.abstractText }}</p>

    <div class="mt-3.5 flex flex-wrap gap-1.5">
      <span v-for="t in paper.tags" :key="t" class="chip">{{ t }}</span>
      <span v-for="c in concepts" :key="c.key" class="chip !border-dashed !text-ink-3">{{ c.nameZh || c.name }}</span>
    </div>

    <div class="mt-auto flex items-center justify-between border-t border-rule-2 pt-3.5 [margin-top:max(1rem,auto)]">
      <div class="flex gap-3 font-mono text-[11px] text-ink-3">
        <span>{{ paper.pageCount }} 页</span>
        <span>{{ paper.chunkCount }} 片段</span>
        <span>{{ paper.concepts.length }} 概念</span>
      </div>
      <div class="flex items-center gap-1">
        <button class="btn btn-quiet !px-2 !py-1 text-[12.5px]" data-demo="paper-read" @click="$emit('read')"><BookOpen :size="14" />阅读</button>
        <button class="btn btn-quiet !px-2 !py-1 text-[12.5px]" data-demo="paper-ask" @click="$emit('ask')"><MessagesSquare :size="14" />提问</button>
        <button class="btn btn-quiet !px-1.5 !py-1 opacity-0 transition-opacity group-hover:opacity-100 hover:!text-vermilion" title="从文献库移除" data-demo="paper-remove" @click="$emit('remove')">
          <Trash :size="14" />
        </button>
      </div>
    </div>
  </article>
</template>
