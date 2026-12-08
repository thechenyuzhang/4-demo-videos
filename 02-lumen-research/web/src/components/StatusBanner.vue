<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useHealth } from '@/stores/health'

const health = useHealth()
const el = ref<HTMLElement | null>(null)
const message = computed(() => {
  if (health.backend === 'down') return '后端服务未连接（localhost:4201）。请在项目目录运行 ./dev.sh 启动。'
  if (health.backend === 'up' && health.info && !health.info.ollama)
    return '本地 Ollama 未连接——文献浏览、PDF 阅读、笔记与图谱仍可用，AI 生成与语义检索暂不可用。请运行 ollama serve。'
  return ''
})

// Full-height workspaces subtract the banner so nothing is pushed below the fold.
watch(
  message,
  async () => {
    await nextTick()
    document.documentElement.style.setProperty('--banner-h', `${el.value?.offsetHeight ?? 0}px`)
  },
  { immediate: true },
)
</script>

<template>
  <div v-if="message" ref="el" class="sticky top-0 z-40 border-b border-vermilion/25 bg-vermilion-soft/95 px-8 py-2 text-[12.5px] text-vermilion-2 backdrop-blur" data-demo="status-banner">
    {{ message }}
  </div>
</template>
