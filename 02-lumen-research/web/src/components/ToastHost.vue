<script setup lang="ts">
import { CircleCheck, Info, X } from '@lucide/vue'
import { useToast } from '@/stores/toast'

const toast = useToast()
</script>

<template>
  <div class="pointer-events-none fixed bottom-5 right-5 z-[80] flex w-[360px] flex-col gap-2.5" data-demo="toasts">
    <TransitionGroup name="list">
      <div
        v-for="t in toast.items"
        :key="t.id"
        class="pointer-events-auto relative overflow-hidden rounded-xl border border-rule-2 bg-card/95 py-3 pl-4 pr-9 shadow-[var(--shadow-lift)] backdrop-blur"
      >
        <span
          class="absolute inset-y-0 left-0 w-[3px]"
          :class="t.kind === 'error' ? 'bg-vermilion' : t.kind === 'success' ? 'bg-viridian' : 'bg-ochre'"
        />
        <div class="flex items-start gap-2.5">
          <CircleCheck v-if="t.kind === 'success'" :size="16" class="mt-0.5 shrink-0 text-viridian" />
          <Info v-else :size="16" class="mt-0.5 shrink-0" :class="t.kind === 'error' ? 'text-vermilion' : 'text-ochre'" />
          <div class="min-w-0">
            <div class="text-[13.5px] font-semibold text-ink">{{ t.title }}</div>
            <div v-if="t.body" class="mt-0.5 line-clamp-2 text-[12.5px] leading-relaxed text-ink-3">{{ t.body }}</div>
            <button v-if="t.action" class="mt-1.5 text-[12px] font-medium text-viridian hover:underline" @click="t.action.run(); toast.dismiss(t.id)">
              {{ t.action.label }} →
            </button>
          </div>
        </div>
        <button class="absolute right-2.5 top-2.5 text-ink-4 hover:text-ink" @click="toast.dismiss(t.id)"><X :size="14" /></button>
      </div>
    </TransitionGroup>
  </div>
</template>
