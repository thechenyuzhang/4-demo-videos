<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { ArrowUpRight, Square } from '@lucide/vue'

const props = defineProps<{ busy?: boolean; placeholder?: string; modelLabel?: string }>()
const emit = defineEmits<{ send: [text: string]; stop: [] }>()
const text = defineModel<string>({ default: '' })
const area = ref<HTMLTextAreaElement | null>(null)

function resize() {
  const el = area.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${Math.min(el.scrollHeight, 200)}px`
}
watch(text, () => nextTick(resize))

function submit() {
  if (props.busy || !text.value.trim()) return
  emit('send', text.value)
  text.value = ''
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    submit()
  }
}
defineExpose({ focus: () => area.value?.focus() })
</script>

<template>
  <div class="rounded-2xl border border-rule bg-card/90 shadow-[var(--shadow-paper)] transition-shadow focus-within:border-viridian-3/60 focus-within:shadow-[0_0_0_4px_rgba(15,92,77,0.08),var(--shadow-paper)]">
    <textarea
      ref="area"
      v-model="text"
      rows="1"
      class="block max-h-[200px] w-full resize-none bg-transparent px-5 pb-1 pt-4 font-display text-[16.5px] leading-relaxed text-ink outline-none placeholder:font-display placeholder:italic placeholder:text-ink-4"
      :placeholder="placeholder ?? '向 Lumen 提问…'"
      data-demo="composer-input"
      @keydown="onKey"
    />
    <div class="flex items-center gap-3 px-4 pb-3 pt-1">
      <span class="font-mono text-[10.5px] text-ink-4">Enter 发送 · Shift+Enter 换行</span>
      <span class="ml-auto font-mono text-[10.5px] text-ink-4">{{ modelLabel ?? 'qwen3:4b-instruct-8k · 本地推理' }}</span>
      <button v-if="busy" class="btn btn-ghost !px-3 !py-1.5" @click="emit('stop')"><Square :size="12" />停止</button>
      <button v-else class="btn btn-primary !px-3.5 !py-1.5" :disabled="!text.trim()" data-demo="composer-send" @click="submit">
        发送<ArrowUpRight :size="14" />
      </button>
    </div>
  </div>
</template>
