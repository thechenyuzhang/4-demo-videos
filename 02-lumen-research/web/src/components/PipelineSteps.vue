<script setup lang="ts">
import { Check, CloudDownload, Database, FileText, Scissors, Binary, X } from '@lucide/vue'
import type { ImportJob } from '@/lib/types'

defineProps<{ job: ImportJob; compact?: boolean }>()
defineEmits<{ dismiss: [] }>()

const icons = { download: CloudDownload, parse: FileText, chunk: Scissors, embed: Binary, index: Database }
</script>

<template>
  <div class="paper-card animate-rise overflow-hidden" data-demo="pipeline" :data-status="job.status">
    <div class="flex items-center gap-3 px-5 pt-4">
      <span class="label-caps">{{ job.source === 'upload' ? 'PDF 上传' : 'arXiv 导入' }}</span>
      <span class="font-mono text-[11px] text-ink-4">{{ job.input }}</span>
      <span class="ml-auto font-mono text-[11px]" :class="job.status === 'error' ? 'text-vermilion' : 'text-viridian'">
        {{ job.status === 'done' ? '完成' : job.status === 'error' ? '失败' : `${job.progress}%` }}
      </span>
      <button v-if="job.status !== 'running'" class="text-ink-4 hover:text-ink" @click="$emit('dismiss')"><X :size="14" /></button>
    </div>
    <div class="truncate px-5 pt-1 font-display text-[17px] text-ink">{{ job.title ?? '正在获取论文信息…' }}</div>

    <ol class="relative mt-4 grid grid-cols-5 px-3 pb-4">
      <li v-for="(s, i) in job.stages" :key="s.key" class="relative flex flex-col items-center text-center">
        <span
          v-if="i > 0"
          class="absolute right-1/2 top-[15px] h-px w-full transition-colors duration-500"
          :class="s.status === 'pending' ? 'bg-rule' : 'bg-viridian/60'"
        />
        <span
          class="relative z-10 flex h-[30px] w-[30px] items-center justify-center rounded-full border transition-all duration-500"
          :class="{
            'border-rule bg-card text-ink-4': s.status === 'pending',
            'border-viridian bg-viridian-soft text-viridian shadow-[0_0_0_4px_rgba(15,92,77,0.1)]': s.status === 'active',
            'border-viridian bg-viridian text-paper': s.status === 'done',
            'border-vermilion bg-vermilion-soft text-vermilion': s.status === 'error',
          }"
        >
          <Check v-if="s.status === 'done'" :size="14" :stroke-width="2.4" />
          <X v-else-if="s.status === 'error'" :size="14" />
          <component :is="icons[s.key]" v-else :size="14" :class="s.status === 'active' ? 'animate-pulse' : ''" />
        </span>
        <span class="mt-2 text-[12.5px] font-medium" :class="s.status === 'pending' ? 'text-ink-4' : 'text-ink'">{{ s.label }}</span>
        <span v-if="!compact" class="mt-0.5 line-clamp-2 min-h-[28px] px-1 font-mono text-[10px] leading-snug text-ink-3">{{ s.detail ?? '' }}</span>
      </li>
    </ol>
    <div class="h-[3px] bg-paper-3">
      <div
        class="h-full transition-all duration-700 ease-out"
        :class="job.status === 'error' ? 'bg-vermilion' : 'bg-viridian'"
        :style="{ width: `${job.status === 'error' ? 100 : job.progress}%` }"
      />
    </div>
    <div v-if="job.error" class="px-5 py-2 text-[12px] text-vermilion">{{ job.error }}</div>
  </div>
</template>
