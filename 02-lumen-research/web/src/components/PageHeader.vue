<script setup lang="ts">
defineProps<{ kicker: string; title: string; subtitle?: string }>()
</script>

<template>
  <header class="flex items-end justify-between gap-6 border-b border-rule pb-5">
    <div class="min-w-0 animate-rise">
      <div class="label-caps flex items-center gap-2">
        <span class="h-px w-6 bg-vermilion" />
        {{ kicker }}
      </div>
      <h1 class="mt-2 font-display text-[38px] font-[520] leading-[1.05] tracking-[-0.01em] text-ink">{{ title }}</h1>
      <p v-if="subtitle" class="mt-2 max-w-2xl text-[14px] leading-relaxed text-ink-3">{{ subtitle }}</p>
    </div>
    <div class="flex shrink-0 items-center gap-2"><slot /></div>
  </header>
</template>
