import { useQuery } from '@tanstack/react-query'
import { Bell, BellOff, ChevronDown, LogOut, Repeat2, Wifi, WifiOff } from 'lucide-react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Switch } from '@/components/ui/switch'
import { useToggleOpen } from '@/hooks/mutations'
import { useAnalytics, useStore } from '@/hooks/queries'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { compactYuan, waitTone } from '@/lib/format'
import { useRealtime } from '@/lib/realtime'
import type { Merchant } from '@/lib/types'
import { cn } from '@/lib/utils'

const DEMO_PASSWORD = 'merchant123'

function Metric({ label, value, tone, demo }: { label: string; value: string; tone?: string; demo?: string }) {
  return (
    <div className="flex flex-col justify-center px-4" data-demo={demo}>
      <span className="text-[11px] text-slate-500">{label}</span>
      <span className={cn('num text-[15px] leading-tight font-semibold text-slate-900', tone)}>{value}</span>
    </div>
  )
}

export function Topbar() {
  const store = useStore()
  const analytics = useAnalytics()
  const { status, soundOn, setSoundOn } = useRealtime()
  const { session, login, logout } = useAuth()
  const navigate = useNavigate()
  const toggle = useToggleOpen()
  const shops = useQuery({ queryKey: ['shops'], queryFn: api.shops, staleTime: 60000 })
  const m = store.data
  const today = analytics.data?.today

  const switchTo = async (shop: Merchant) => {
    try {
      await login(shop.slug, DEMO_PASSWORD)
      navigate('/')
      toast.success(`已切换到「${shop.name}」`)
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  return (
    <header className="flex h-16 shrink-0 items-center border-b border-slate-200 bg-white/90 px-4 backdrop-blur" data-demo="topbar">
      <div className="flex min-w-0 items-center gap-3 pr-4">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-tomato-50 text-xl ring-1 ring-tomato/15">{m?.logo ?? '🍽️'}</div>
        <div className="min-w-0">
          <div className="truncate text-[15px] font-semibold text-slate-900" data-demo="store-name">
            {m?.name ?? '加载中…'}
          </div>
          <div className="truncate text-xs text-slate-500">{m?.location}</div>
        </div>
      </div>
      <label
        className={cn(
          'flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-full px-3 text-xs font-medium ring-1 transition-colors',
          m?.is_open ? 'bg-basil-50 text-basil-700 ring-basil/25' : 'bg-slate-100 text-slate-500 ring-slate-300',
        )}
      >
        <Switch
          checked={!!m?.is_open}
          disabled={!m || toggle.isPending}
          onCheckedChange={(v) => toggle.mutate(v)}
          data-demo="header-store-open"
          className="data-checked:bg-basil"
        />
        {m?.is_open ? '营业中' : '休息中'}
      </label>
      <div className="ml-2 hidden h-9 items-stretch divide-x divide-slate-200 lg:flex">
        <Metric label="今日营业额" value={today ? compactYuan(today.revenue_cents) : '—'} demo="kpi-revenue" />
        <Metric label="今日订单" value={today ? String(today.orders) : '—'} demo="kpi-orders" />
        <Metric label="排队中" value={m ? `${m.queue_length} 单` : '—'} demo="kpi-queue" />
        <Metric label="新单预计等待" value={m ? (m.is_open ? `${m.wait_minutes} 分钟` : '休息中') : '—'} tone={waitTone(m?.wait_level)} demo="kpi-wait" />
      </div>
      <div className="ml-auto flex items-center gap-2">
        <span
          data-demo="realtime-status"
          data-status={status}
          className={cn(
            'hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 md:inline-flex',
            status === 'open' ? 'bg-basil-50 text-basil-700 ring-basil/20' : 'bg-saffron-50 text-saffron-700 ring-saffron/30',
          )}
        >
          {status === 'open' ? <Wifi className="size-3.5" /> : <WifiOff className="size-3.5" />}
          {status === 'open' ? '实时连接中' : status === 'connecting' ? '连接中…' : '重连中…'}
          {status === 'open' && <span className="relative flex size-1.5"><span className="absolute inline-flex size-full animate-ping rounded-full bg-basil opacity-75" /><span className="relative inline-flex size-1.5 rounded-full bg-basil" /></span>}
        </span>
        <button
          onClick={() => {
            setSoundOn(!soundOn)
            toast(soundOn ? '已关闭新订单提示音' : '已开启新订单提示音')
          }}
          data-demo="sound-toggle"
          title={soundOn ? '关闭提示音' : '开启提示音'}
          className={cn(
            'flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium ring-1 transition-colors',
            soundOn ? 'bg-tomato-50 text-tomato-700 ring-tomato/20' : 'bg-white text-slate-500 ring-slate-200 hover:bg-slate-50',
          )}
        >
          {soundOn ? <Bell className="size-3.5" /> : <BellOff className="size-3.5" />}
          <span className="hidden xl:inline">{soundOn ? '提示音开' : '开启提示音'}</span>
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger
            data-demo="account-menu"
            className="flex h-9 items-center gap-2 rounded-lg px-2 text-sm text-slate-700 outline-none hover:bg-slate-100"
          >
            <span className="flex size-7 items-center justify-center rounded-full bg-slate-100 text-sm">{session?.user.avatar}</span>
            <span className="hidden max-w-32 truncate xl:inline">{session?.user.name}</span>
            <ChevronDown className="size-4 text-slate-400" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuLabel className="flex items-center gap-2 text-xs text-slate-500">
              <Repeat2 className="size-3.5" /> 切换演示门店
            </DropdownMenuLabel>
            {(shops.data ?? []).map((s) => (
              <DropdownMenuItem key={s.id} onSelect={() => void switchTo(s)} data-demo={`switch-${s.slug}`} className="gap-2">
                <span className="text-base">{s.logo}</span>
                <span className="flex-1 truncate">{s.name}</span>
                {s.id === m?.id && <span className="text-[11px] text-tomato">当前</span>}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={logout} className="gap-2 text-rose-600" data-demo="account-logout">
              <LogOut className="size-4" /> 退出登录
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
