import { ArrowDownRight, ArrowUpRight, ChefHat, CircleSlash, Receipt, ShoppingBag, Timer, Users, type LucideIcon } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Area, AreaChart, Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { FoodImage, PageHeader, Panel, Stars } from '@/components/common'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useAnalytics } from '@/hooks/queries'
import { useNow } from '@/hooks/use-now'
import { clock, compactYuan, paymentLabel, statusMeta, yuan } from '@/lib/format'
import type { Analytics, KPIs } from '@/lib/types'
import { cn } from '@/lib/utils'

// Validated categorical pair (dataviz validator: CVD ΔE 29, contrast ≥ 3:1 on white).
const TODAY = '#ff5a36'
const YESTERDAY = '#2563eb'
const AXIS = { fontSize: 11, fill: '#94a3b8' }

type Metric = 'orders' | 'revenue'

function Delta({ cur, prev, invert = false, unit = '%' }: { cur: number; prev: number; invert?: boolean; unit?: '%' | 'abs' }) {
  if (!prev && !cur) return <span className="text-[11px] text-slate-400">与昨日持平</span>
  const diff = unit === '%' ? (prev ? (cur - prev) / prev : 1) : cur - prev
  if (Math.abs(diff) < (unit === '%' ? 0.005 : 0.05)) return <span className="text-[11px] text-slate-400">与昨日同时段持平</span>
  const up = diff > 0
  const good = invert ? !up : up
  const Icon = up ? ArrowUpRight : ArrowDownRight
  const abs = Math.abs(diff)
  const text = unit === '%' ? `${(abs * 100).toFixed(0)}%` : Number.isInteger(abs) ? String(abs) : abs.toFixed(1)
  return (
    <span className={cn('inline-flex items-center gap-0.5 text-[11px] font-medium', good ? 'text-basil-700' : 'text-rose-600')}>
      <Icon className="size-3.5" />
      <span className="num">{text}</span>
      <span className="font-normal text-slate-400">vs 昨日同时段</span>
    </span>
  )
}

function Kpi({ icon: Icon, label, value, sub, demo }: { icon: LucideIcon; label: string; value: ReactNode; sub: ReactNode; demo: string }) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgb(15_23_42/0.04)]" data-demo={demo}>
      <div className="flex items-center gap-1.5 text-xs text-slate-500">
        <Icon className="size-3.5 text-slate-400" />
        {label}
      </div>
      <div className="num mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">{value}</div>
      <div className="mt-1">{sub}</div>
    </div>
  )
}

function KpiRow({ t, y }: { t: KPIs; y: KPIs }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6" data-demo="analytics-kpis">
      <Kpi icon={Receipt} label="今日营业额" value={yuan(t.revenue_cents)} sub={<Delta cur={t.revenue_cents} prev={y.revenue_cents} />} demo="kpi-card-revenue" />
      <Kpi icon={ShoppingBag} label="有效订单" value={t.orders} sub={<Delta cur={t.orders} prev={y.orders} />} demo="kpi-card-orders" />
      <Kpi icon={Receipt} label="客单价" value={yuan(t.avg_ticket_cents)} sub={<Delta cur={t.avg_ticket_cents} prev={y.avg_ticket_cents} />} demo="kpi-card-ticket" />
      <Kpi icon={Users} label="下单顾客" value={t.customers} sub={<Delta cur={t.customers} prev={y.customers} />} demo="kpi-card-customers" />
      <Kpi
        icon={Timer}
        label="平均出餐"
        value={
          <>
            {t.avg_prep_minutes ? t.avg_prep_minutes.toFixed(1) : '—'}
            <span className="ml-0.5 text-sm font-normal text-slate-400">分钟</span>
          </>
        }
        sub={<Delta cur={t.avg_prep_minutes} prev={y.avg_prep_minutes} invert unit="abs" />}
        demo="kpi-card-prep"
      />
      <Kpi icon={CircleSlash} label="拒单" value={t.rejected} sub={<Delta cur={t.rejected} prev={y.rejected} invert unit="abs" />} demo="kpi-card-rejected" />
    </div>
  )
}

interface TipPayload {
  name?: string
  value?: number
  color?: string
  dataKey?: string | number
}

function ChartTip({ active, payload, label, metric, labelFmt }: { active?: boolean; payload?: TipPayload[]; label?: string | number; metric: Metric; labelFmt: (l: string | number) => string }) {
  if (!active || !payload?.length || label === undefined) return null
  return (
    <div className="rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-xs shadow-lg backdrop-blur">
      <div className="mb-1 font-medium text-slate-700">{labelFmt(label)}</div>
      {payload.map((p) => (
        <div key={String(p.dataKey)} className="flex items-center gap-2">
          <span className="size-2 rounded-full" style={{ background: p.color }} />
          <span className="text-slate-500">{p.name}</span>
          <span className="num ml-auto pl-4 font-semibold text-slate-900">{metric === 'revenue' ? yuan(p.value ?? 0, 0) : `${p.value} 单`}</span>
        </div>
      ))}
    </div>
  )
}

function MetricToggle({ value, onChange, demo }: { value: Metric; onChange: (m: Metric) => void; demo: string }) {
  return (
    <ToggleGroup type="single" value={value} onValueChange={(v) => v && onChange(v as Metric)} variant="outline" size="sm" data-demo={demo}>
      <ToggleGroupItem value="orders" className="h-7 px-2.5 text-xs">
        订单数
      </ToggleGroupItem>
      <ToggleGroupItem value="revenue" className="h-7 px-2.5 text-xs">
        营业额
      </ToggleGroupItem>
    </ToggleGroup>
  )
}

function Legend({ items }: { items: { color: string; label: string; dashed?: boolean }[] }) {
  return (
    <div className="flex items-center gap-3 text-[11px] text-slate-500">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          {i.dashed ? (
            <span className="w-3.5 border-t-2 border-dashed" style={{ borderColor: i.color }} />
          ) : (
            <span className="size-2.5 rounded-[3px]" style={{ background: i.color }} />
          )}
          {i.label}
        </span>
      ))}
    </div>
  )
}

function HourlyChart({ a }: { a: Analytics }) {
  const [metric, setMetric] = useState<Metric>('orders')
  const now = useNow(60000)
  const nowHour = new Date(now).getHours()
  const data = useMemo(() => {
    const active = a.hourly.filter((h) => h.orders || h.yesterday_orders).map((h) => h.hour)
    const start = Math.min(6, active[0] ?? 6)
    const end = Math.max(22, active[active.length - 1] ?? 22)
    return a.hourly
      .filter((h) => h.hour >= start && h.hour <= end)
      .map((h) => ({
        hour: h.hour,
        today: h.hour > nowHour ? null : metric === 'orders' ? h.orders : h.revenue_cents,
        yesterday: metric === 'orders' ? h.yesterday_orders : h.yesterday_revenue_cents,
      }))
  }, [a.hourly, metric, nowHour])
  return (
    <Panel
      title="分时段订单"
      description="今日 vs 昨日 · 午晚高峰一目了然"
      action={
        <div className="flex items-center gap-3">
          <Legend items={[{ color: TODAY, label: '今日' }, { color: YESTERDAY, label: '昨日', dashed: true }]} />
          <MetricToggle value={metric} onChange={setMetric} demo="chart-hourly-metric" />
        </div>
      }
      className="xl:col-span-2"
    >
      <div className="h-64" data-demo="chart-hourly">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }} barCategoryGap={3}>
            <CartesianGrid vertical={false} stroke="#f1f5f9" />
            <XAxis dataKey="hour" tick={AXIS} tickLine={false} axisLine={{ stroke: '#e2e8f0' }} tickFormatter={(h: number) => `${h}时`} interval={1} />
            <YAxis
              tick={AXIS}
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
              width={metric === 'revenue' ? 60 : 40}
              tickFormatter={(v: number) => (metric === 'revenue' ? compactYuan(v) : String(v))}
            />
            <Tooltip
              cursor={{ fill: 'rgb(148 163 184 / 0.12)' }}
              content={<ChartTip metric={metric} labelFmt={(l) => `${l}:00 – ${l}:59`} />}
            />
            <Bar dataKey="today" name="今日" fill={TODAY} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
            <Line
              dataKey="yesterday"
              name="昨日"
              type="monotone"
              stroke={YESTERDAY}
              strokeWidth={2}
              strokeDasharray="5 4"
              dot={false}
              activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </Panel>
  )
}

function DailyChart({ a }: { a: Analytics }) {
  const [metric, setMetric] = useState<Metric>('revenue')
  const data = a.daily.map((d) => ({ date: d.date, value: metric === 'orders' ? d.orders : d.revenue_cents }))
  const total = a.daily.reduce((s, d) => s + (metric === 'orders' ? d.orders : d.revenue_cents), 0)
  const md = (s: string | number) => {
    const [, m, d] = String(s).split('-')
    return `${Number(m)}/${Number(d)}`
  }
  return (
    <Panel
      title="近 14 天趋势"
      description={
        <>
          合计 <b className="num text-slate-700">{metric === 'orders' ? `${total.toLocaleString()} 单` : yuan(total, 0)}</b>
        </>
      }
      action={<MetricToggle value={metric} onChange={setMetric} demo="chart-daily-metric" />}
    >
      <div className="h-64" data-demo="chart-daily">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
            <defs>
              <linearGradient id="dailyFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={TODAY} stopOpacity={0.28} />
                <stop offset="100%" stopColor={TODAY} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="#f1f5f9" />
            <XAxis dataKey="date" tick={AXIS} tickLine={false} axisLine={{ stroke: '#e2e8f0' }} tickFormatter={md} interval={1} />
            <YAxis
              tick={AXIS}
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
              width={metric === 'revenue' ? 60 : 40}
              tickFormatter={(v: number) => (metric === 'revenue' ? compactYuan(v) : String(v))}
            />
            <Tooltip
              cursor={{ stroke: '#cbd5e1', strokeDasharray: '3 3' }}
              content={<ChartTip metric={metric} labelFmt={(l) => `${md(l)} ${new Date(String(l)).toDateString() === new Date().toDateString() ? '（今天）' : ''}`} />}
            />
            <Area
              dataKey="value"
              name={metric === 'orders' ? '订单数' : '营业额'}
              type="monotone"
              stroke={TODAY}
              strokeWidth={2}
              fill="url(#dailyFill)"
              dot={false}
              activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Panel>
  )
}

function TopItems({ a }: { a: Analytics }) {
  const max = Math.max(1, ...a.top_items.map((t) => t.qty))
  return (
    <Panel title="热销菜品 TOP 6" description="近 7 天 · 按销量">
      <ol className="space-y-2.5" data-demo="top-items">
        {a.top_items.map((t, i) => (
          <li key={t.name} className="flex items-center gap-3" data-demo="top-item">
            <span className={cn('num w-4 text-center text-sm font-bold', i < 3 ? 'text-tomato' : 'text-slate-300')}>{i + 1}</span>
            <FoodImage src={t.image} alt={t.name} className="size-10 shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-sm font-medium text-slate-800">{t.name}</span>
                <span className="num shrink-0 text-xs text-slate-500">
                  <b className="text-slate-900">{t.qty}</b> 份 · {yuan(t.revenue_cents, 0)}
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-tomato" style={{ width: `${(t.qty / max) * 100}%`, opacity: 1 - i * 0.11 }} />
              </div>
            </div>
          </li>
        ))}
        {a.top_items.length === 0 && <li className="py-6 text-center text-xs text-slate-400">近 7 天暂无销量</li>}
      </ol>
    </Panel>
  )
}

const NEGATIVE = new Set(['偏咸', '偏油', '等太久'])

function Ratings({ a }: { a: Analytics }) {
  const r = a.reviews
  const max = Math.max(1, ...Object.values(r.distribution))
  return (
    <Panel title="顾客评分" description={`共 ${r.count} 条评价 · ${r.unreplied} 条待回复`}>
      <div className="flex gap-5" data-demo="rating-distribution">
        <div className="flex w-24 shrink-0 flex-col items-center justify-center rounded-xl bg-saffron-50/70 py-3">
          <div className="num text-3xl font-bold text-slate-900">{r.average.toFixed(1)}</div>
          <Stars value={r.average} size={12} />
          <div className="num mt-1 text-[11px] text-slate-500">{r.count} 条</div>
        </div>
        <div className="flex-1 space-y-1.5">
          {[5, 4, 3, 2, 1].map((s) => {
            const n = r.distribution[String(s)] ?? 0
            return (
              <div key={s} className="flex items-center gap-2 text-xs" title={`${s} 星：${n} 条`}>
                <span className="num w-6 text-slate-500">{s}★</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-saffron" style={{ width: `${(n / max) * 100}%` }} />
                </div>
                <span className="num w-8 text-right text-slate-600">{n}</span>
              </div>
            )
          })}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-1.5" data-demo="rating-tags">
        {r.top_tags.map((t) => (
          <span
            key={t.tag}
            className={cn(
              'rounded-full px-2 py-0.5 text-[11px] ring-1 ring-inset',
              NEGATIVE.has(t.tag) ? 'bg-rose-50 text-rose-700 ring-rose-200' : 'bg-slate-50 text-slate-600 ring-slate-200',
            )}
          >
            {t.tag} <span className="num text-slate-400">{t.count}</span>
          </span>
        ))}
      </div>
    </Panel>
  )
}

function SegmentBar({ parts, demo }: { parts: { key: string; label: string; value: number; color: string }[]; demo: string }) {
  const total = parts.reduce((s, p) => s + p.value, 0)
  return (
    <div data-demo={demo}>
      <div className="flex h-3 gap-[2px] overflow-hidden rounded-full bg-slate-100">
        {total > 0 &&
          parts
            .filter((p) => p.value > 0)
            .map((p) => (
              <div key={p.key} title={`${p.label}：${p.value}（${((p.value / total) * 100).toFixed(0)}%）`} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} />
            ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5">
        {parts.map((p) => (
          <div key={p.key} className="flex items-center gap-2 text-xs">
            <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: p.color }} />
            <span className="text-slate-600">{p.label}</span>
            <span className="num ml-auto font-medium text-slate-900">{p.value}</span>
            <span className="num w-9 text-right text-slate-400">{total ? `${Math.round((p.value / total) * 100)}%` : '–'}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// Same state colours as the order board (status palette, always shown with a label + count).
const STATUS_COLORS: Record<string, string> = {
  completed: '#64748b',
  ready: '#2f9e44',
  preparing: '#0ea5e9',
  accepted: '#ffb020',
  placed: '#ff5a36',
  rejected: '#e11d48',
  cancelled: '#cbd5e1',
}

function Mix({ a }: { a: Analytics }) {
  const payments = ['campus_card', 'qr'].map((k) => ({ key: k, label: paymentLabel[k], value: a.payments[k] ?? 0, color: k === 'campus_card' ? TODAY : YESTERDAY }))
  const order = ['completed', 'ready', 'preparing', 'accepted', 'placed', 'rejected', 'cancelled']
  const statuses = order.filter((s) => a.statuses[s] !== undefined).map((s) => ({ key: s, label: statusMeta[s].label, value: a.statuses[s], color: STATUS_COLORS[s] }))
  return (
    <Panel title="订单构成" description="支付方式（近 7 天）· 今日订单状态">
      <div className="space-y-5">
        <div>
          <div className="mb-2 text-xs font-medium text-slate-500">支付方式</div>
          <SegmentBar parts={payments} demo="payment-split" />
        </div>
        <div>
          <div className="mb-2 text-xs font-medium text-slate-500">今日订单状态</div>
          <SegmentBar parts={statuses} demo="status-breakdown" />
        </div>
      </div>
    </Panel>
  )
}

export default function AnalyticsPage() {
  const q = useAnalytics()
  const a = q.data
  return (
    <div className="p-6" data-demo="analytics-page">
      <PageHeader
        title="经营分析"
        description={a ? `数据更新于 ${clock(a.generated_at)} · 每 30 秒自动刷新，新订单实时计入` : '正在汇总今日数据…'}
        actions={
          q.isFetching && a ? (
            <span className="flex items-center gap-1.5 text-xs text-slate-400">
              <ChefHat className="size-3.5 animate-pulse" /> 同步中
            </span>
          ) : null
        }
      />
      {!a ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-[104px] rounded-xl" />
            ))}
          </div>
          <div className="grid gap-4 xl:grid-cols-3">
            <Skeleton className="h-80 rounded-xl xl:col-span-2" />
            <Skeleton className="h-80 rounded-xl" />
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <KpiRow t={a.today} y={a.yesterday} />
          <div className="grid gap-4 xl:grid-cols-3">
            <HourlyChart a={a} />
            <DailyChart a={a} />
          </div>
          <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
            <TopItems a={a} />
            <Ratings a={a} />
            <Mix a={a} />
          </div>
        </div>
      )}
    </div>
  )
}
