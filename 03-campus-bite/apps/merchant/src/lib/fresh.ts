import { useSyncExternalStore } from 'react'

// Orders that just arrived over the WebSocket, highlighted on the board for a few seconds.
const fresh = new Set<number>()
const timers = new Map<number, ReturnType<typeof setTimeout>>()
const listeners = new Set<() => void>()
let version = 0

function emit() {
  version++
  for (const l of listeners) l()
}

export function markFresh(id: number, ms = 8000) {
  fresh.add(id)
  clearTimeout(timers.get(id))
  timers.set(
    id,
    setTimeout(() => {
      fresh.delete(id)
      timers.delete(id)
      emit()
    }, ms),
  )
  emit()
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

export function useIsFresh(id: number): boolean {
  useSyncExternalStore(subscribe, () => version)
  return fresh.has(id)
}
