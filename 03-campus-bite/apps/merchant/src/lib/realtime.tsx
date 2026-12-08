import { useQueryClient, type QueryClient, type QueryKey } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { useAuth } from './auth'
import { WS_URL } from './config'
import { markFresh } from './fresh'
import { yuan } from './format'
import { chime, unlockAudio } from './sound'
import type { Merchant, Order, RealtimeEvent, Review } from './types'

export type ConnState = 'connecting' | 'open' | 'reconnecting'

type Listener = (ev: RealtimeEvent) => void

interface RealtimeState {
  status: ConnState
  subscribe: (fn: Listener) => () => void
  soundOn: boolean
  setSoundOn: (on: boolean) => void
  lastEventAt: number | null
}

const RealtimeContext = createContext<RealtimeState | null>(null)
const SOUND_KEY = 'campusbite.merchant.sound'
const ACTIVE: Order['status'][] = ['placed', 'accepted', 'preparing', 'ready']

function upsert(list: Order[] | undefined, o: Order): Order[] {
  const rest = (list ?? []).filter((x) => x.id !== o.id)
  return [o, ...rest]
}

function createInvalidator(qc: QueryClient) {
  const pending = new Map<string, QueryKey>()
  let timer: ReturnType<typeof setTimeout> | null = null
  return (...keys: QueryKey[]) => {
    for (const k of keys) pending.set(JSON.stringify(k), k)
    if (timer) return
    timer = setTimeout(() => {
      timer = null
      for (const k of pending.values()) void qc.invalidateQueries({ queryKey: k })
      pending.clear()
    }, 350)
  }
}

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const qc = useQueryClient()
  const [status, setStatus] = useState<ConnState>('connecting')
  const [lastEventAt, setLastEventAt] = useState<number | null>(null)
  const [soundOn, setSoundOnState] = useState(() => localStorage.getItem(SOUND_KEY) !== 'off')
  const listeners = useRef(new Set<Listener>())
  const soundRef = useRef(soundOn)
  const merchantId = session?.user.merchant_id ?? 0

  const setSoundOn = useCallback((on: boolean) => {
    if (on) unlockAudio()
    soundRef.current = on
    localStorage.setItem(SOUND_KEY, on ? 'on' : 'off')
    setSoundOnState(on)
  }, [])

  // Browsers need a gesture before audio: unlock on the first click anywhere.
  useEffect(() => {
    const unlock = () => soundRef.current && unlockAudio()
    window.addEventListener('pointerdown', unlock)
    return () => window.removeEventListener('pointerdown', unlock)
  }, [])

  const handle = useCallback(
    (ev: RealtimeEvent, invalidate: (...k: QueryKey[]) => void) => {
      switch (ev.type) {
        case 'order.created': {
          const o = ev.data as Order
          qc.setQueryData<Order[]>(['orders', 'active'], (prev) => upsert(prev, o))
          markFresh(o.id)
          if (soundRef.current) chime()
          const items = o.items.map((i) => `${i.name}×${i.qty}`).join('、')
          toast.success(`新订单 ${o.pickup_code} · ${yuan(o.total_cents)}`, {
            description: `${o.user_name}：${items}`,
            duration: 5000,
          })
          invalidate(['orders', 'active'], ['orders', 'today'], ['analytics'], ['store'])
          break
        }
        case 'order.updated': {
          const o = ev.data as Order
          qc.setQueryData<Order[]>(['orders', 'active'], (prev) =>
            ACTIVE.includes(o.status) ? upsert(prev, o) : (prev ?? []).filter((x) => x.id !== o.id),
          )
          qc.setQueryData<Order[]>(['orders', 'today'], (prev) => (prev ? upsert(prev, o) : prev))
          if (o.status === 'cancelled') toast.info(`订单 ${o.pickup_code} 已被同学取消`, { description: '款项已自动退回' })
          invalidate(['orders', 'active'], ['orders', 'today'], ['analytics'], ['store'])
          break
        }
        case 'queue.updated':
          invalidate(['store'])
          break
        case 'shop.updated': {
          const m = ev.data as Merchant
          if (m.id === merchantId) qc.setQueryData(['store'], m)
          break
        }
        case 'menu.updated': {
          const d = ev.data as { merchant_id: number }
          if (d.merchant_id === merchantId) invalidate(['menu'])
          break
        }
        case 'review.created': {
          const r = ev.data as Review
          toast(`收到新评价 ${'★'.repeat(r.rating)}`, { description: r.content || r.tags.join(' · ') || r.items })
          invalidate(['reviews'], ['analytics'])
          break
        }
        case 'demo.reset':
          toast.info('演示数据已重置')
          void qc.invalidateQueries()
          break
      }
    },
    [qc, merchantId],
  )

  useEffect(() => {
    if (!session) return
    let ws: WebSocket | null = null
    let retry = 0
    let timer: ReturnType<typeof setTimeout> | null = null
    let closed = false
    let everOpened = false
    const invalidate = createInvalidator(qc)

    const connect = () => {
      setStatus(everOpened ? 'reconnecting' : 'connecting')
      ws = new WebSocket(`${WS_URL}/api/v1/ws?token=${encodeURIComponent(session.token)}`)
      ws.onopen = () => {
        retry = 0
        setStatus('open')
        // Re-sync everything we may have missed while disconnected.
        if (everOpened) void qc.invalidateQueries()
        everOpened = true
      }
      ws.onmessage = (msg) => {
        let ev: RealtimeEvent
        try {
          ev = JSON.parse(String(msg.data)) as RealtimeEvent
        } catch {
          return
        }
        setLastEventAt(Date.now())
        handle(ev, invalidate)
        for (const l of listeners.current) l(ev)
      }
      ws.onclose = () => {
        if (closed) return
        setStatus('reconnecting')
        const delay = Math.min(10000, 800 * 2 ** retry++)
        timer = setTimeout(connect, delay)
      }
      ws.onerror = () => ws?.close()
    }
    connect()
    return () => {
      closed = true
      if (timer) clearTimeout(timer)
      ws?.close()
    }
  }, [session, qc, handle])

  const subscribe = useCallback((fn: Listener) => {
    listeners.current.add(fn)
    return () => {
      listeners.current.delete(fn)
    }
  }, [])

  const value = useMemo(
    () => ({ status, subscribe, soundOn, setSoundOn, lastEventAt }),
    [status, subscribe, soundOn, setSoundOn, lastEventAt],
  )
  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>
}

export function useRealtime(): RealtimeState {
  const ctx = useContext(RealtimeContext)
  if (!ctx) throw new Error('useRealtime outside RealtimeProvider')
  return ctx
}
