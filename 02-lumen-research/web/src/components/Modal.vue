<script setup lang="ts">
import { X } from '@lucide/vue'
import { onBeforeUnmount, onMounted } from 'vue'

const props = defineProps<{ open: boolean; title: string; kicker?: string; width?: string }>()
const emit = defineEmits<{ close: [] }>()

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.open) emit('close')
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="open" class="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-ink/25 px-4 py-[7vh] backdrop-blur-[2px]" @mousedown.self="emit('close')">
        <div class="paper-card w-full animate-rise !rounded-2xl !bg-paper" :style="{ maxWidth: width ?? '720px' }">
          <div class="flex items-start justify-between border-b border-rule px-7 pb-4 pt-6">
            <div>
              <div v-if="kicker" class="label-caps">{{ kicker }}</div>
              <h2 class="mt-1 font-display text-[26px] font-[540] leading-tight">{{ title }}</h2>
            </div>
            <button class="btn btn-quiet -mr-2" aria-label="关闭" @click="emit('close')"><X :size="18" /></button>
          </div>
          <div class="px-7 py-5"><slot /></div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
