import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CalendarClock, ChefHat, CircleCheckBig, Clock3, CreditCard, HandPlatter, Loader2, QrCode, StickyNote, X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { clock, elapsed, minutesUntil, yuan } from '@/lib/format'
import { useIsFresh } from '@/lib/fresh'
import type { Order } from '@/lib/types'
import { cn } from '@/lib/utils'
import { RejectDialog } from './RejectDialog'

type Action = 'accept' | 'start' | 'ready' | 'complete' | 'reject'

const SUCCESS: Record<Action, (o: Order) => string> = {
  accept: (o) => `已接单 ${o.pickup_code}，学生端已同步`,
  start: (o) => `${o.pickup_code} 开始制作`,
  ready: (o) => `${o.pickup_code} 已出餐，已通知 ${o.user_name} 取餐`,
  complete: (o) => `${o.pickup_code} 已核销取餐`,
  reject: (o) => `已拒单 ${o.pickup_code}，${yuan(o.refunded_cents || o.total_cents)} 已${o.payment_method === 'campus_card' ? '退回校园卡' : '原路退回'}`,
}

const ACTIVE = ['placed', 'accepted', 'preparing', 'ready']

function useTransition() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ order, action, reason }: { order: Order; action: Action; reason?: string }) => api.transition(order.id, action, reason),
    onSuccess: (o, { action }) => {
      qc.setQueryData<Order[]>(['orders', 'active'], (prev) => {
        const rest = (prev ?? []).filter((x) => x.id !== o.id)
        return ACTIVE.includes(o.status) ? [o, ...rest] : rest
      })
      qc.setQueryData<Order[]>(['orders', 'today'], (prev) => (prev ? [o, ...prev.filter((x) => x.id !== o.id)] : prev))
      void qc.invalidateQueries({ queryKey: ['orders'] })
      void qc.invalidateQueries({ queryKey: ['store'] })
      if (action === 'reject') toast.warning(SUCCESS.reject(o))
      else toast.success(SUCCESS[action](o))
    },
    onError: (e: Error) => {
      toast.error(e.message)
      void qc.invalidateQueries({ queryKey: ['orders'] })
    },
  })
}

function Eta({ order, now }: { order: Order; now: number }) {
  if (order.status === 'ready') {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap text-basil-700">
        <HandPlatter className="size-3.5" /> 已出餐 {order.ready_at ? elapsed(order.ready_at, now) : ''}
      </span>
    )
  }
  const mins = minutesUntil(order.estimated_ready_at, now)
  if (mins === null) return null
  const late = mins < 0
  return (
    <span className={cn('inline-flex items-center gap-1 whitespace-nowrap', late ? 'font-medium text-tomato' : 'text-slate-600')}>
      <Clock3 className="size-3.5" />
      预计 {clock(order.estimated_ready_at)} 出餐
      <span className="num text-slate-400">· {late ? `超时 ${-mins} 分` : mins === 0 ? '马上' : `${mins} 分后`}</span>
    </span>
  )
}

export function OrderCard({ order, now }: { order: Order; now: number }) {
  const fresh = useIsFresh(order.id)
  const transition = useTransition()
  const [rejectOpen, setRejectOpen] = useState(false)
  const pending = transition.isPending
  const run = (action: Action, reason?: string) =>
    transition.mutate({ order, action, reason }, { onSuccess: () => setRejectOpen(false) })
  const pendingAction = transition.variables?.action

  return (
    <article
      data-demo="order-card"
      data-order-id={order.id}
      data-status={order.status}
      data-pickup-code={order.pickup_code}
      className={cn(
        'group @container animate-in fade-in zoom-in-[0.98] slide-in-from-top-2 rounded-xl border bg-white p-3 shadow-[0_1px_2px_rgb(15_23_42/0.05)] transition-shadow duration-300 hover:shadow-md',
        fresh ? 'animate-fresh border-tomato/60 ring-2 ring-tomato/25' : 'border-slate-200',
      )}
    >
      <div className="flex items-center gap-2">
        <span className="num font-mono text-[22px] leading-none font-bold tracking-tight text-slate-900" data-demo="order-code">
          {order.pickup_code}
        </span>
        {fresh && <span className="rounded bg-tomato px-1.5 py-0.5 text-[10px] font-semibold text-white">NEW</span>}
        {order.pickup_at && (
          <span className="inline-flex items-center gap-1 rounded bg-saffron-50 px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-saffron-700">
            <CalendarClock className="size-3" />预约 {clock(order.pickup_at)}
          </span>
        )}
        {order.queue_position > 0 && (
          <span
            className="num ml-auto shrink-0 rounded-md bg-slate-50 px-1.5 py-0.5 text-[11px] whitespace-nowrap text-slate-400 ring-1 ring-slate-200/70"
            title="厨房排队位置"
          >
            排队 <b className="text-sm font-semibold text-slate-700">{order.queue_position}</b>/{order.queue_total}
          </span>
        )}
      </div>
      <div className="mt-1.5 flex min-w-0 items-center gap-1.5 text-xs whitespace-nowrap text-slate-500">
        <span className="truncate font-medium text-slate-700">{order.user_name}</span>
        <span className="text-slate-300">·</span>
        <span>{clock(order.created_at)} 下单</span>
        <span className="text-slate-300">·</span>
        <span className="num">{elapsed(order.created_at, now)}</span>
      </div>

      <ul className="mt-2.5 space-y-1.5 border-t border-dashed border-slate-200 pt-2.5">
        {order.items.map((it) => (
          <li key={it.id} className="text-[13px]">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-medium text-slate-800">{it.name}</span>
              <span className="num shrink-0 font-semibold text-slate-900">×{it.qty}</span>
            </div>
            {it.options_text && <div className="text-xs text-slate-500">{it.options_text}</div>}
          </li>
        ))}
      </ul>

      {order.note && (
        <div className="mt-2 flex items-start gap-1.5 rounded-md bg-saffron-50 px-2 py-1.5 text-xs text-saffron-700">
          <StickyNote className="mt-px size-3.5 shrink-0" />
          {order.note}
        </div>
      )}

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
        <Eta order={order} now={now} />
        <span className="ml-auto inline-flex items-center gap-1 text-slate-500">
          {order.payment_method === 'campus_card' ? <CreditCard className="size-3.5" /> : <QrCode className="size-3.5" />}
          <span className="num font-semibold text-slate-900">{yuan(order.total_cents)}</span>
        </span>
      </div>

      <div className="mt-3 flex gap-2">
        {order.status === 'placed' && (
          <>
            <Button size="sm" className="h-8 flex-1" disabled={pending} onClick={() => run('accept')} data-demo="order-accept">
              {pending && pendingAction === 'accept' ? <Loader2 className="animate-spin" /> : <CircleCheckBig />} 接单
            </Button>
            <Button size="sm" variant="outline" className="h-8 px-2.5" disabled={pending} onClick={() => run('start')} title="跳过接单，直接开始制作" data-demo="order-start">
              <ChefHat /> <span className="hidden @min-[15rem]:inline">直接制作</span>
            </Button>
          </>
        )}
        {order.status === 'accepted' && (
          <Button size="sm" className="h-8 flex-1 bg-sky-600 hover:bg-sky-600/90" disabled={pending} onClick={() => run('start')} data-demo="order-start">
            {pending && pendingAction === 'start' ? <Loader2 className="animate-spin" /> : <ChefHat />} 开始制作
          </Button>
        )}
        {order.status === 'preparing' && (
          <Button size="sm" className="h-8 flex-1 bg-basil hover:bg-basil/90" disabled={pending} onClick={() => run('ready')} data-demo="order-ready">
            {pending && pendingAction === 'ready' ? <Loader2 className="animate-spin" /> : <HandPlatter />} 出餐 · 通知取餐
          </Button>
        )}
        {order.status === 'ready' && (
          <Button size="sm" className="h-8 flex-1 bg-ink hover:bg-ink/90" disabled={pending} onClick={() => run('complete')} data-demo="order-complete">
            {pending && pendingAction === 'complete' ? <Loader2 className="animate-spin" /> : <CircleCheckBig />} 确认取餐 · 核销
          </Button>
        )}
        {(order.status === 'placed' || order.status === 'accepted') && (
          <Button
            size="sm"
            variant="ghost"
            className="h-8 px-2 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
            disabled={pending}
            onClick={() => setRejectOpen(true)}
            title="拒单"
            aria-label="拒单"
            data-demo="order-reject"
          >
            <X /> <span className={cn(order.status === 'placed' && 'hidden @min-[15rem]:inline')}>拒单</span>
          </Button>
        )}
      </div>
      {rejectOpen && (
        <RejectDialog order={order} open={rejectOpen} onOpenChange={setRejectOpen} pending={pending} onConfirm={(r) => run('reject', r)} />
      )}
    </article>
  )
}
