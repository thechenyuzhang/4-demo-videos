import { defineStore } from 'pinia'
import { ref } from 'vue'

export interface Toast {
  id: number
  kind: 'success' | 'error' | 'info'
  title: string
  body?: string
  action?: { label: string; run: () => void }
}

let seq = 0

export const useToast = defineStore('toast', () => {
  const items = ref<Toast[]>([])

  function push(t: Omit<Toast, 'id'>, ttl = 4800) {
    const id = ++seq
    items.value.push({ ...t, id })
    if (items.value.length > 4) items.value.shift()
    window.setTimeout(() => dismiss(id), ttl)
    return id
  }

  function dismiss(id: number) {
    items.value = items.value.filter((t) => t.id !== id)
  }

  return {
    items,
    push,
    dismiss,
    success: (title: string, body?: string, action?: Toast['action']) => push({ kind: 'success', title, body, action }),
    error: (title: string, body?: string) => push({ kind: 'error', title, body }, 7000),
    info: (title: string, body?: string, action?: Toast['action']) => push({ kind: 'info', title, body, action }),
  }
})
