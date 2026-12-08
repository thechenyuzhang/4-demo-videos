<script setup lang="ts">
import type { Component } from 'vue'

defineProps<{ icon?: Component; title: string; body?: string }>()
</script>

<template>
  <div class="flex flex-col items-center justify-center px-6 py-14 text-center">
    <div v-if="icon" class="mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-rule bg-card/70 text-ink-3">
      <component :is="icon" :size="22" :stroke-width="1.5" />
    </div>
    <div class="font-display text-[21px] text-ink">{{ title }}</div>
    <p v-if="body" class="mt-1.5 max-w-sm text-[13.5px] leading-relaxed text-ink-3">{{ body }}</p>
    <div class="mt-5 flex gap-2"><slot /></div>
  </div>
</template>
