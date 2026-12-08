<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { renderMarkdown } from '@/lib/markdown'

const props = defineProps<{
  source: string
  available?: number[]
  streaming?: boolean
  compact?: boolean
  activeCite?: number | null
}>()
const emit = defineEmits<{
  'cite-enter': [n: number, el: HTMLElement]
  'cite-leave': []
  'cite-click': [n: number]
}>()

const root = ref<HTMLElement | null>(null)
const html = ref('')
let frame = 0

function render() {
  frame = 0
  html.value = renderMarkdown(props.source)
  void nextTick(decorate)
}

function decorate() {
  if (!root.value) return
  const available = props.available ? new Set(props.available) : null
  root.value.querySelectorAll<HTMLElement>('.cite').forEach((el) => {
    const n = Number(el.dataset.cite)
    el.classList.toggle('missing', !!available && !available.has(n))
    el.classList.toggle('active', props.activeCite === n)
  })
}

watch(
  () => props.source,
  () => {
    if (props.streaming) {
      if (!frame) frame = requestAnimationFrame(render)
    } else {
      if (frame) cancelAnimationFrame(frame)
      render()
    }
  },
  { immediate: true },
)
watch(() => [props.available?.length, props.activeCite], () => nextTick(decorate))
onBeforeUnmount(() => frame && cancelAnimationFrame(frame))

function target(e: Event): HTMLElement | null {
  const el = (e.target as HTMLElement).closest?.('.cite') as HTMLElement | null
  return el && !el.classList.contains('missing') ? el : null
}
function onOver(e: MouseEvent) {
  const el = target(e)
  if (el) emit('cite-enter', Number(el.dataset.cite), el)
}
function onOut(e: MouseEvent) {
  if (target(e)) emit('cite-leave')
}
function onClick(e: MouseEvent) {
  const el = target(e)
  if (el) emit('cite-click', Number(el.dataset.cite))
}
</script>

<template>
  <div
    ref="root"
    class="prose-lumen"
    :class="[{ 'prose-compact': compact }, streaming ? 'caret-last' : '']"
    @mouseover="onOver"
    @mouseout="onOut"
    @click="onClick"
    v-html="html"
  />
</template>
