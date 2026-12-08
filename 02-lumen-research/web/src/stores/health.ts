import { defineStore } from 'pinia'
import { ref } from 'vue'
import { api } from '@/lib/api'
import type { Health } from '@/lib/types'

export const useHealth = defineStore('health', () => {
  const backend = ref<'unknown' | 'up' | 'down'>('unknown')
  const info = ref<Health | null>(null)
  let timer: number | undefined

  async function check() {
    try {
      info.value = await api.health()
      backend.value = 'up'
    } catch {
      backend.value = 'down'
    }
  }

  function start() {
    if (timer) return
    void check()
    timer = window.setInterval(check, 15000)
  }

  return { backend, info, check, start }
})
