import { useQuery } from '@tanstack/react-query'
import {
  BarChart3,
  ChefHat,
  ClipboardList,
  LogOut,
  MessageSquareText,
  ServerCog,
  Store,
  UtensilsCrossed,
} from 'lucide-react'
import { Suspense } from 'react'
import { NavLink, Outlet } from 'react-router'
import { Skeleton } from '@/components/ui/skeleton'
import { useActiveOrders } from '@/hooks/queries'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useRealtime } from '@/lib/realtime'
import { cn } from '@/lib/utils'
import { Topbar } from './Topbar'

const NAV = [
  { to: '/', label: '实时订单看板', icon: ClipboardList, demo: 'nav-board', badge: 'orders' as const },
  { to: '/menu', label: '菜单管理', icon: UtensilsCrossed, demo: 'nav-menu' },
  { to: '/store', label: '门店设置', icon: Store, demo: 'nav-store' },
  { to: '/analytics', label: '经营分析', icon: BarChart3, demo: 'nav-analytics' },
  { to: '/reviews', label: '评价管理', icon: MessageSquareText, demo: 'nav-reviews', badge: 'reviews' as const },
  { to: '/ops', label: '云原生运维', icon: ServerCog, demo: 'nav-ops' },
]

function Brand() {
  return (
    <div className="flex items-center gap-2.5 px-3 py-4 xl:px-4">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-tomato text-white shadow-[0_6px_16px_-6px_rgb(255_90_54/0.8)]">
        <ChefHat className="size-5" />
      </div>
      <div className="hidden min-w-0 xl:block">
        <div className="truncate text-[15px] font-semibold tracking-tight text-white">
          食刻 <span className="text-tomato">CampusBite</span>
        </div>
        <div className="text-[11px] tracking-wide text-slate-400">商家中心 · Merchant Console</div>
      </div>
    </div>
  )
}

export function AppShell() {
  const { session, logout } = useAuth()
  const { status } = useRealtime()
  const orders = useActiveOrders()
  const reviews = useQuery({ queryKey: ['reviews', 'unreplied'], queryFn: () => api.reviews('unreplied'), refetchInterval: 60000 })
  const counts = {
    orders: orders.data?.filter((o) => o.status === 'placed').length ?? 0,
    reviews: reviews.data?.summary.unreplied ?? 0,
  }

  return (
    <div className="flex h-dvh overflow-hidden bg-canvas">
      <aside className="flex w-[68px] shrink-0 flex-col bg-ink text-slate-300 xl:w-60" data-demo="sidebar">
        <Brand />
        <nav className="mt-2 flex flex-1 flex-col gap-1 px-2.5">
          <div className="hidden px-2 pb-1 text-[10px] font-semibold tracking-[0.14em] text-slate-500 uppercase xl:block">运营</div>
          {NAV.map((item) => {
            const badge = item.badge ? counts[item.badge] : 0
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                data-demo={item.demo}
                title={item.label}
                className={({ isActive }) =>
                  cn(
                    'group relative flex h-10 items-center gap-3 rounded-lg px-3 text-[13.5px] font-medium transition-colors',
                    isActive ? 'bg-white/[0.08] text-white' : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-100',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={cn(
                        'absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full bg-tomato transition-opacity',
                        isActive ? 'opacity-100' : 'opacity-0',
                      )}
                    />
                    <item.icon className={cn('size-[18px] shrink-0', isActive ? 'text-tomato' : 'text-slate-500 group-hover:text-slate-300')} />
                    <span className="hidden truncate xl:inline">{item.label}</span>
                    {badge > 0 && (
                      <span
                        className={cn(
                          'num ml-auto hidden min-w-5 rounded-full px-1.5 text-center text-[11px] leading-5 font-semibold xl:inline',
                          item.badge === 'orders' ? 'bg-tomato text-white' : 'bg-white/10 text-slate-200',
                        )}
                      >
                        {badge}
                      </span>
                    )}
                    {badge > 0 && <span className="absolute top-2 right-2 size-2 rounded-full bg-tomato xl:hidden" />}
                  </>
                )}
              </NavLink>
            )
          })}
        </nav>
        <div className="border-t border-white/5 p-2.5">
          <div className="flex items-center gap-2.5 rounded-lg px-2 py-2">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-base">{session?.user.avatar || '👩‍🍳'}</div>
            <div className="hidden min-w-0 flex-1 xl:block">
              <div className="truncate text-[13px] font-medium text-slate-100">{session?.user.name}</div>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                <span className={cn('size-1.5 rounded-full', status === 'open' ? 'bg-basil' : 'animate-blink bg-saffron')} />
                {status === 'open' ? 'WebSocket 已连接' : '正在连接…'}
              </div>
            </div>
            <button
              onClick={logout}
              title="退出登录"
              data-demo="logout"
              className="hidden rounded-md p-1.5 text-slate-500 hover:bg-white/5 hover:text-slate-200 xl:block"
            >
              <LogOut className="size-4" />
            </button>
          </div>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
          <Suspense fallback={<PageFallback />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  )
}

function PageFallback() {
  return (
    <div className="space-y-4 p-6">
      <Skeleton className="h-7 w-40" />
      <div className="grid grid-cols-3 gap-4">
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-28 rounded-xl" />
      </div>
      <Skeleton className="h-72 rounded-xl" />
    </div>
  )
}
