import { ChefHat, ChevronsLeft, ChevronsRight, CircleCheckBig, ClipboardList, HandPlatter, Inbox, PackageCheck, Timer } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { OrderCard } from '@/components/board/OrderCard'
import { EmptyState } from '@/components/common'
import { Skeleton } from '@/components/ui/skeleton'
import { useActiveOrders, useStore, useTodayOrders } from '@/hooks/queries'
import { useNow } from '@/hooks/use-now'
import { clock, yuan } from '@/lib/format'
import type { Order, OrderStatus } from '@/lib/types'
import { cn } from '@/lib/utils'

const COLUMNS: { status: OrderStatus; title: string; hint: string; accent: string; dot: string; icon: ReactNode }[] = [
  { status: 'placed', title: '新订单', hint: '等待接单', accent: 'border-t-tomato', dot: 'bg-tomato', icon: <Inbox className="size-4" /> },
  { status: 'accepted', title: '已接单', hint: '等待制作', accent: 'border-t-saffron', dot: 'bg-saffron', icon: <ClipboardList className="size-4" /> },
  { status: 'preparing', title: '制作中', hint: '后厨出餐中', accent: 'border-t-sky-500', dot: 'bg-sky-500', icon: <ChefHat className="size-4" /> },
  { status: 'ready', title: '待取餐', hint: '等待同学取餐', accent: 'border-t-basil', dot: 'bg-basil', icon: <HandPlatter className="size-4" /> },
]

function sortFor(status: OrderStatus, list: Order[]): Order[] {
  const by = (a: Order, b: Order) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  if (status === 'placed') return [...list].sort((a, b) => -by(a, b)) // newest on top
  if (status === 'ready') return [...list].sort((a, b) => new Date(a.ready_at ?? 0).getTime() - new Date(b.ready_at ?? 0).getTime())
  return [...list].sort((a, b) => (a.queue_position || 99) - (b.queue_position || 99) || by(a, b))
}

function ColumnSkeleton() {
  return (
    <div className="space-y-3">
      {[0, 1].map((i) => (
        <div key={i} className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
          <Skeleton className="h-6 w-20" />
          <Skeleton className="h-3 w-32" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
      ))}
    </div>
  )
}

export default function BoardPage() {
  const now = useNow(15000)
  const active = useActiveOrders()
  const today = useTodayOrders()
  const store = useStore()
  const [showDone, setShowDone] = useState(() => window.innerWidth >= 1500)
  const orders = active.data ?? []
  const done = (today.data ?? [])
    .filter((o) => o.status === 'completed')
    .sort((a, b) => new Date(b.completed_at ?? 0).getTime() - new Date(a.completed_at ?? 0).getTime())
  const refused = (today.data ?? []).filter((o) => o.status === 'rejected' || o.status === 'cancelled').length
  const kitchen = orders.filter((o) => o.status !== 'ready').length

  return (
    <div className="flex h-full flex-col p-4" data-demo="board">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-slate-900">实时订单看板</h1>
          <p className="text-xs text-slate-500">新订单通过 WebSocket 实时推送 · 状态变更同步至学生端</p>
        </div>
        <div className="ml-auto flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-slate-600 ring-1 ring-slate-200">
            <ChefHat className="size-3.5 text-sky-600" /> 厨房内 <b className="num text-slate-900">{kitchen}</b> 单
          </span>
          {store.data && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-slate-600 ring-1 ring-slate-200">
              <Timer className="size-3.5 text-saffron-700" /> 出餐能力 <b className="num text-slate-900">{store.data.prep_capacity}</b> 单/批 ·{' '}
              <b className="num text-slate-900">{store.data.avg_prep_minutes}</b> 分钟
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-slate-600 ring-1 ring-slate-200">
            <PackageCheck className="size-3.5 text-basil" /> 今日完成 <b className="num text-slate-900">{done.length}</b> 单
          </span>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto pb-1">
        {COLUMNS.map((col) => {
          const list = sortFor(col.status, orders.filter((o) => o.status === col.status))
          return (
            <section
              key={col.status}
              data-demo={`column-${col.status}`}
              className={cn('flex min-w-[210px] flex-1 flex-col rounded-xl border border-t-[3px] border-slate-200 bg-slate-100/70', col.accent)}
            >
              <header className="flex items-center gap-2 px-3 pt-2.5 pb-2">
                <span className="text-slate-500">{col.icon}</span>
                <h2 className="text-sm font-semibold text-slate-800">{col.title}</h2>
                <span className={cn('num rounded-full px-2 text-xs leading-5 font-semibold text-white', list.length ? col.dot : 'bg-slate-300')} data-demo={`column-${col.status}-count`}>
                  {list.length}
                </span>
                <span className="ml-auto text-[11px] text-slate-400">{col.hint}</span>
              </header>
              <div className="scrollbar-thin min-h-0 flex-1 space-y-2.5 overflow-y-auto px-2.5 pb-2.5">
                {active.isLoading ? (
                  <ColumnSkeleton />
                ) : list.length === 0 ? (
                  <EmptyState
                    icon={col.icon}
                    title={col.status === 'placed' ? '暂无新订单' : `暂无${col.title}订单`}
                    hint={col.status === 'placed' ? '同学下单后会实时出现在这里，并有提示音' : undefined}
                  />
                ) : (
                  list.map((o) => <OrderCard key={o.id} order={o} now={now} />)
                )}
              </div>
            </section>
          )
        })}

        <section
          data-demo="column-completed"
          className={cn(
            'flex shrink-0 flex-col rounded-xl border border-t-[3px] border-slate-200 border-t-slate-400 bg-white transition-[width] duration-300',
            showDone ? 'w-[260px]' : 'w-14',
          )}
        >
          <button
            onClick={() => setShowDone((v) => !v)}
            data-demo="toggle-completed"
            className={cn('flex items-center gap-2 px-3 pt-2.5 pb-2 text-left hover:bg-slate-50', !showDone && 'flex-col px-0')}
            title={showDone ? '收起' : '展开今日已完成'}
          >
            <CircleCheckBig className="size-4 text-slate-500" />
            {showDone ? (
              <>
                <h2 className="text-sm font-semibold text-slate-800">今日已完成</h2>
                <span className="num rounded-full bg-slate-400 px-2 text-xs leading-5 font-semibold text-white">{done.length}</span>
                <ChevronsRight className="ml-auto size-4 text-slate-400" />
              </>
            ) : (
              <>
                <span className="num rounded-full bg-slate-400 px-1.5 text-xs leading-5 font-semibold text-white">{done.length}</span>
                <span className="text-xs font-medium text-slate-600 [writing-mode:vertical-rl]">今日已完成</span>
                <ChevronsLeft className="size-4 text-slate-400" />
              </>
            )}
          </button>
          {showDone && (
            <>
              <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-2 pb-2">
                {done.length === 0 ? (
                  <EmptyState icon={<CircleCheckBig className="size-4" />} title="今天还没有完成的订单" />
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {done.slice(0, 60).map((o) => (
                      <li key={o.id} className="flex items-center gap-2 px-1.5 py-2 text-xs animate-in fade-in" data-demo="completed-row" data-order-id={o.id}>
                        <span className="num w-11 font-mono font-semibold text-slate-700">{o.pickup_code}</span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-slate-700">{o.items.map((i) => i.name).join('、')}</div>
                          <div className="text-slate-400">
                            {o.user_name} · {clock(o.completed_at)}
                          </div>
                        </div>
                        <span className="num font-medium text-slate-900">{yuan(o.total_cents, 0)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="border-t border-slate-100 px-3 py-2 text-[11px] text-slate-400">今日拒单 / 取消 {refused} 单 · 已自动退款</div>
            </>
          )}
        </section>
      </div>
    </div>
  )
}
