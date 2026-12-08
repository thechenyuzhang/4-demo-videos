import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  Bot,
  Boxes,
  CircleCheck,
  CircleX,
  Cpu,
  Database,
  Gauge,
  Globe,
  HardDrive,
  Layers,
  MemoryStick,
  Network,
  Radio,
  Server,
  ShieldCheck,
  ShoppingBag,
  Timer,
  TriangleAlert,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { PageHeader, Panel } from '@/components/common'
import { Skeleton } from '@/components/ui/skeleton'
import { api, probe } from '@/lib/api'
import { API_URL } from '@/lib/config'
import { bytes, dateTime, duration } from '@/lib/format'
import { buckets, first, parsePrometheus, quantile, sum, type Sample } from '@/lib/prometheus'
import type { Dependency } from '@/lib/types'
import { cn } from '@/lib/utils'

const POLL_MS = 3000
const HISTORY = 60
// Probe / long-lived routes are excluded so the numbers describe real user traffic.
const NOISE = new Set(['/metrics', '/healthz', '/readyz', '/api/v1/ops/status', '/api/v1/ws', '/api/v1/ai/chat'])
const business = (l: Record<string, string>) => !NOISE.has(l.route)
const fmtMs = (s: number | null | undefined) => (s == null ? '—' : s * 1000 < 10 ? (s * 1000).toFixed(1) : (s * 1000).toFixed(0))

interface Point {
  t: number
  rps: number
  errRate: number
  p50: number | null
  p95: number | null
  inflight: number
  ws: number
  goroutines: number
  heap: number
  cacheHit: number | null
  eventsPerMin: number
}

interface Totals {
  requests: number
  events: number
  orders: number
  transitions: number
  aiTools: number
  aiTurns: number
  rateLimited: number
  cacheHits: number
  cacheMisses: number
}

interface ProbeResult {
  ok: boolean
  status: number
  ms: number
  text: string
}

function snapshotTotals(s: Sample[]): Totals {
  return {
    requests: sum(s, 'campusbite_http_requests_total', business),
    events: sum(s, 'campusbite_events_published_total'),
    orders: sum(s, 'campusbite_orders_created_total'),
    transitions: sum(s, 'campusbite_order_transitions_total'),
    aiTools: sum(s, 'campusbite_ai_tool_calls_total'),
    aiTurns: sum(s, 'campusbite_ai_requests_total'),
    rateLimited: sum(s, 'campusbite_rate_limited_total'),
    cacheHits: sum(s, 'campusbite_cache_requests_total', (l) => l.result === 'hit'),
    cacheMisses: sum(s, 'campusbite_cache_requests_total', (l) => l.result === 'miss'),
  }
}

/** Polls /metrics + probes and derives rate()/histogram_quantile() style series in the browser. */
function useTelemetry() {
  const [history, setHistory] = useState<Point[]>([])
  const [totals, setTotals] = useState<Totals | null>(null)
  const [probes, setProbes] = useState<{ metrics?: ProbeResult; healthz?: ProbeResult; readyz?: ProbeResult }>({})
  const [latest, setLatest] = useState<Sample[]>([])
  const prev = useRef<{ t: number; samples: Sample[] } | null>(null)

  useEffect(() => {
    let alive = true
    let timer: ReturnType<typeof setTimeout>
    const tick = async () => {
      const [metrics, healthz, readyz] = await Promise.all([probe('/metrics'), probe('/healthz'), probe('/readyz')])
      if (!alive) return
      setProbes({ metrics, healthz, readyz })
      if (metrics.ok) {
        const t = Date.now()
        const samples = parsePrometheus(metrics.text)
        const cur = snapshotTotals(samples)
        setTotals(cur)
        setLatest(samples)
        const p = prev.current
        if (p) {
          const dt = Math.max(0.5, (t - p.t) / 1000)
          const before = snapshotTotals(p.samples)
          const reqDelta = Math.max(0, cur.requests - before.requests)
          const errDelta = Math.max(
            0,
            sum(samples, 'campusbite_http_requests_total', (l) => business(l) && l.status.startsWith('5')) -
              sum(p.samples, 'campusbite_http_requests_total', (l) => business(l) && l.status.startsWith('5')),
          )
          const hb = buckets(samples, 'campusbite_http_request_duration_seconds', business)
          const pb = buckets(p.samples, 'campusbite_http_request_duration_seconds', business)
          const hitD = cur.cacheHits - before.cacheHits
          const missD = cur.cacheMisses - before.cacheMisses
          const point: Point = {
            t,
            rps: reqDelta / dt,
            errRate: reqDelta ? errDelta / reqDelta : 0,
            p50: quantile(0.5, pb, hb),
            p95: quantile(0.95, pb, hb),
            inflight: first(samples, 'campusbite_http_in_flight_requests'),
            ws: first(samples, 'campusbite_ws_connections'),
            goroutines: first(samples, 'go_goroutines'),
            heap: first(samples, 'go_memstats_heap_alloc_bytes'),
            cacheHit: hitD + missD > 0 ? hitD / (hitD + missD) : null,
            eventsPerMin: (Math.max(0, cur.events - before.events) / dt) * 60,
          }
          setHistory((h) => [...h.slice(-(HISTORY - 1)), point])
        }
        prev.current = { t, samples }
      }
      timer = setTimeout(tick, POLL_MS)
    }
    void tick()
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [])

  return { history, totals, probes, latest }
}

function Sparkline({ values, color = '#ff5a36', height = 36 }: { values: (number | null)[]; color?: string; height?: number }) {
  const w = 200
  if (values.length < 2) {
    return (
      <div style={{ height }} className="flex items-end">
        <div className="h-px w-full bg-slate-100" />
      </div>
    )
  }
  const pts = values.map((v) => v ?? 0)
  const max = Math.max(...pts)
  const x = (i: number) => (i / (pts.length - 1)) * w
  // Flat zero series sit on the baseline; otherwise scale to the window max.
  const y = (v: number) => (max > 0 ? height - 2 - (v / max) * (height - 6) : height - 2)
  const line = pts.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const area = `${line} L${w},${height} L0,${height} Z`
  return (
    <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" className="w-full overflow-visible" style={{ height }}>
      <path d={area} fill={color} opacity={0.1} />
      <path d={line} fill="none" stroke={color} strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  )
}

function MetricCard({
  icon: Icon,
  label,
  value,
  unit,
  hint,
  series,
  color,
  tone,
  demo,
}: {
  icon: LucideIcon
  label: string
  value: ReactNode
  unit?: string
  hint?: ReactNode
  series?: (number | null)[]
  color?: string
  tone?: 'warn' | 'bad'
  demo: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col rounded-xl border bg-white p-3.5 shadow-[0_1px_2px_rgb(15_23_42/0.04)]',
        tone === 'bad' ? 'border-rose-300' : tone === 'warn' ? 'border-saffron/60' : 'border-slate-200/80',
      )}
      data-demo={demo}
    >
      <div className="flex items-center gap-1.5 text-xs text-slate-500">
        <Icon className="size-3.5 text-slate-400" />
        {label}
      </div>
      <div className="mt-1 flex items-baseline gap-1">
        <span className="num text-xl font-semibold tracking-tight text-slate-900">{value}</span>
        {unit && <span className="text-xs text-slate-400">{unit}</span>}
      </div>
      {hint && <div className="num text-[11px] text-slate-400">{hint}</div>}
      {series && (
        <div className="mt-auto pt-2">
          <Sparkline values={series} color={color} />
        </div>
      )}
    </div>
  )
}

function ProbeBadge({ path, r, demo }: { path: string; r?: ProbeResult; demo: string }) {
  const state = !r ? 'pending' : r.ok ? 'ok' : 'fail'
  return (
    <div
      className={cn(
        'flex items-center gap-2 rounded-lg px-3 py-2 ring-1 ring-inset',
        state === 'ok' ? 'bg-basil-50 ring-basil/25' : state === 'fail' ? 'bg-rose-50 ring-rose-300' : 'bg-slate-50 ring-slate-200',
      )}
      data-demo={demo}
      data-state={state}
    >
      {state === 'fail' ? <CircleX className="size-4 text-rose-600" /> : <CircleCheck className={cn('size-4', state === 'ok' ? 'text-basil' : 'text-slate-300')} />}
      <div className="leading-tight">
        <div className="font-mono text-xs font-semibold text-slate-800">GET {path}</div>
        <div className="num text-[11px] text-slate-500">{r ? `${r.status || '无响应'} · ${r.ms.toFixed(0)} ms` : '探测中…'}</div>
      </div>
    </div>
  )
}

const DEP_ICON: Record<string, LucideIcon> = { database: Database, 'cache / pub-sub': Zap, 'AI inference': Bot }
const DETAIL_LABEL: Record<string, string> = {
  acquired_conns: '使用中连接',
  idle_conns: '空闲连接',
  max_conns: '最大连接',
  total_conns: '连接总数',
  hits: '命中',
  misses: '未命中',
  base_url: '地址',
  model: '模型',
  models: '已加载模型',
}

function DependencyCard({ d }: { d: Dependency }) {
  const Icon = DEP_ICON[d.kind] ?? Server
  const up = d.status === 'up'
  return (
    <div className={cn('rounded-xl border bg-white p-4', up ? 'border-slate-200/80' : 'border-rose-300 bg-rose-50/40')} data-demo="ops-dependency" data-dep={d.name} data-status={d.status}>
      <div className="flex items-start gap-3">
        <div className={cn('flex size-9 items-center justify-center rounded-lg', up ? 'bg-slate-900 text-white' : 'bg-rose-100 text-rose-600')}>
          <Icon className="size-4.5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-slate-900">{d.name}</div>
          <div className="text-[11px] text-slate-500">
            {d.kind}
            {d.version && ` · v${d.version}`}
          </div>
        </div>
        <span
          className={cn(
            'flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium',
            up ? 'bg-basil-50 text-basil-700' : 'bg-rose-100 text-rose-700',
          )}
        >
          <span className={cn('size-1.5 rounded-full', up ? 'bg-basil' : 'animate-blink bg-rose-500')} />
          {up ? '正常' : '异常'}
        </span>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
        <div className="flex justify-between">
          <span className="text-slate-400">探测延迟</span>
          <span className="num font-medium text-slate-700">{d.latency_ms.toFixed(1)} ms</span>
        </div>
        {Object.entries(d.details ?? {}).map(([k, v]) => (
          <div key={k} className="flex justify-between gap-2">
            <span className="shrink-0 text-slate-400">{DETAIL_LABEL[k] ?? k}</span>
            <span className="num truncate font-medium text-slate-700" title={String(v)}>
              {String(v)}
            </span>
          </div>
        ))}
      </div>
      {d.error && <div className="mt-2 truncate rounded bg-rose-100/70 px-2 py-1 font-mono text-[11px] text-rose-700" title={d.error}>{d.error}</div>}
    </div>
  )
}

const METHOD_TONE: Record<string, string> = {
  GET: 'bg-sky-50 text-sky-700',
  POST: 'bg-basil-50 text-basil-700',
  PATCH: 'bg-saffron-50 text-saffron-700',
  PUT: 'bg-saffron-50 text-saffron-700',
  DELETE: 'bg-rose-50 text-rose-700',
}

/** Per-route totals since the instance started (requests, 5xx, mean latency). */
function RouteTable({ samples }: { samples: Sample[] }) {
  const rows = new Map<string, { method: string; route: string; count: number; errors: number; sum: number; n: number }>()
  for (const x of samples) {
    if (!x.labels.route || NOISE.has(x.labels.route)) continue
    const key = `${x.labels.method} ${x.labels.route}`
    const r = rows.get(key) ?? { method: x.labels.method, route: x.labels.route, count: 0, errors: 0, sum: 0, n: 0 }
    if (x.name === 'campusbite_http_requests_total') {
      r.count += x.value
      if (x.labels.status?.startsWith('5')) r.errors += x.value
    } else if (x.name === 'campusbite_http_request_duration_seconds_sum') r.sum += x.value
    else if (x.name === 'campusbite_http_request_duration_seconds_count') r.n += x.value
    else continue
    rows.set(key, r)
  }
  const top = [...rows.values()].filter((r) => r.count > 0).sort((a, b) => b.count - a.count).slice(0, 8)
  const max = Math.max(1, ...top.map((r) => r.count))
  return (
    <Panel title="接口流量 Top 8" description="campusbite_http_requests_total · 自实例启动以来（不含探针 / WS / AI 流式）" bodyClassName="p-0">
      <table className="w-full text-xs" data-demo="ops-routes">
        <thead>
          <tr className="border-b border-slate-100 text-left text-[11px] text-slate-400">
            <th className="py-2 pl-4 font-medium">路由</th>
            <th className="w-40 py-2 font-medium">请求数</th>
            <th className="w-16 py-2 text-right font-medium">5xx</th>
            <th className="w-24 py-2 pr-4 text-right font-medium">平均延迟</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-50">
          {top.map((r) => (
            <tr key={`${r.method} ${r.route}`} className="hover:bg-slate-50/70">
              <td className="py-1.5 pl-4">
                <span className={cn('mr-1.5 inline-block w-12 rounded px-1 text-center font-mono text-[10px] font-semibold', METHOD_TONE[r.method] ?? 'bg-slate-100 text-slate-600')}>
                  {r.method}
                </span>
                <span className="font-mono text-slate-700">{r.route}</span>
              </td>
              <td className="py-1.5">
                <div className="flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-slate-400" style={{ width: `${(r.count / max) * 100}%` }} />
                  </div>
                  <span className="num w-10 text-right font-medium text-slate-800">{r.count}</span>
                </div>
              </td>
              <td className={cn('num py-1.5 text-right', r.errors ? 'font-semibold text-rose-600' : 'text-slate-400')}>{r.errors}</td>
              <td className="num py-1.5 pr-4 text-right text-slate-700">{r.n ? `${fmtMs(r.sum / r.n)} ms` : '—'}</td>
            </tr>
          ))}
          {top.length === 0 && (
            <tr>
              <td colSpan={4} className="py-6 text-center text-slate-400">
                等待第一批业务请求…
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </Panel>
  )
}

function Node({ icon: Icon, title, sub, tone = 'default', className }: { icon: LucideIcon; title: string; sub?: string; tone?: 'default' | 'accent' | 'dark'; className?: string }) {
  return (
    <div
      className={cn(
        'flex items-center gap-2 rounded-lg border px-2.5 py-2',
        tone === 'accent' ? 'border-tomato/40 bg-tomato-50' : tone === 'dark' ? 'border-ink bg-ink text-white' : 'border-slate-200 bg-white',
        className,
      )}
    >
      <Icon className={cn('size-4 shrink-0', tone === 'accent' ? 'text-tomato' : tone === 'dark' ? 'text-slate-300' : 'text-slate-500')} />
      <div className="min-w-0 leading-tight">
        <div className={cn('truncate text-xs font-semibold', tone === 'dark' ? 'text-white' : 'text-slate-800')}>{title}</div>
        {sub && <div className={cn('truncate text-[10px]', tone === 'dark' ? 'text-slate-400' : 'text-slate-500')}>{sub}</div>}
      </div>
    </div>
  )
}

const Arrow = ({ label }: { label?: string }) => (
  <div className="flex flex-col items-center py-1 text-[10px] text-slate-400">
    <div className="h-3 w-px bg-slate-300" />
    {label && <span className="px-1">{label}</span>}
    <div className="size-0 border-x-4 border-t-[5px] border-x-transparent border-t-slate-300" />
  </div>
)

function Topology({ replicas }: { replicas: string }) {
  return (
    <Panel title="部署拓扑" description="Kubernetes（deploy/k8s · Helm chart）— 本地演示为 Docker Compose 等价编排" bodyClassName="p-4" className="h-full">
      <div className="space-y-0" data-demo="ops-topology">
        <div className="grid grid-cols-2 gap-2">
          <Node icon={Globe} title="学生端 App" sub="Expo · m.campusbite" />
          <Node icon={Gauge} title="商家中心" sub="Vite SPA · nginx ×2" />
        </div>
        <Arrow label="HTTPS / WSS" />
        <Node icon={Network} title="Ingress (NGINX)" sub="TLS · WS 长连接超时 · 关闭缓冲" />
        <Arrow />
        <div className="rounded-xl border border-dashed border-tomato/40 bg-tomato-50/40 p-2">
          <div className="mb-1.5 flex items-center justify-between px-0.5 text-[10px] text-tomato-700">
            <span className="font-medium">Deployment · campusbite-api</span>
            <span className="num">{replicas}</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {[0, 1, 2].map((i) => (
              <Node key={i} icon={Boxes} title={i === 2 ? '…' : `api-pod-${i + 1}`} sub={i === 2 ? 'HPA 扩容' : 'Go · :4302'} tone={i === 0 ? 'accent' : 'default'} className={i === 2 ? 'border-dashed opacity-70' : ''} />
            ))}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1 px-0.5 text-[10px] text-slate-500">
            <span className="rounded bg-white px-1.5 py-0.5 ring-1 ring-slate-200">HPA 2–10 · CPU 70%</span>
            <span className="rounded bg-white px-1.5 py-0.5 ring-1 ring-slate-200">PDB minAvailable</span>
            <span className="rounded bg-white px-1.5 py-0.5 ring-1 ring-slate-200">liveness /healthz</span>
            <span className="rounded bg-white px-1.5 py-0.5 ring-1 ring-slate-200">readiness /readyz</span>
          </div>
        </div>
        <Arrow />
        <div className="grid grid-cols-3 gap-2">
          <Node icon={Database} title="PostgreSQL" sub="订单 · 菜单 · 评价" tone="dark" />
          <Node icon={Zap} title="Redis" sub="缓存 · Pub/Sub · 限流" tone="dark" />
          <Node icon={Bot} title="Ollama" sub="本地 AI 推理" tone="dark" />
        </div>
        <p className="pt-3 text-[11px] leading-relaxed text-slate-500">
          订单事件写入 PostgreSQL 后发布到 Redis Pub/Sub，每个 API 实例订阅后通过 WebSocket 推送给自己的连接 —— 横向扩容时商家与学生仍能实时收到状态变化。
        </p>
      </div>
    </Panel>
  )
}

export default function OpsPage() {
  const status = useQuery({ queryKey: ['ops'], queryFn: api.ops, refetchInterval: POLL_MS })
  const { history, totals, probes, latest } = useTelemetry()
  const last = history[history.length - 1]
  const s = status.data
  const col = <K extends keyof Point>(k: K) => history.map((p) => p[k] as number | null)
  const cacheTotal = totals ? totals.cacheHits + totals.cacheMisses : 0
  const cacheRatio = totals && cacheTotal ? totals.cacheHits / cacheTotal : null
  const down = s?.dependencies.filter((d) => d.status !== 'up') ?? []

  return (
    <div className="p-6" data-demo="ops-page">
      <PageHeader
        title="云原生运维"
        description={`实时采集 ${API_URL}/metrics（Prometheus）与健康探针，每 3 秒刷新 · 速率与分位数在浏览器端按采样差值计算`}
        actions={
          <span className="flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs text-slate-500 ring-1 ring-slate-200" data-demo="ops-live">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-basil opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-basil" />
            </span>
            LIVE · {history.length}/{HISTORY} 采样
          </span>
        }
      />

      {down.length > 0 && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700" data-demo="ops-alert">
          <TriangleAlert className="size-4" /> 依赖异常：{down.map((d) => d.name).join('、')} — 请检查对应服务
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6" data-demo="ops-metrics">
        <MetricCard icon={Activity} label="请求速率" value={last ? last.rps.toFixed(2) : '—'} unit="req/s" hint={totals ? `累计 ${totals.requests.toLocaleString()} 次业务请求` : '采集中…'} series={col('rps')} demo="ops-rps" />
        <MetricCard
          icon={TriangleAlert}
          label="5xx 错误率"
          value={last ? (last.errRate * 100).toFixed(1) : '—'}
          unit="%"
          hint="最近 3 秒窗口"
          series={col('errRate')}
          color="#e11d48"
          tone={last && last.errRate > 0.05 ? 'bad' : last && last.errRate > 0 ? 'warn' : undefined}
          demo="ops-error-rate"
        />
        <MetricCard icon={Timer} label="延迟 p50" value={fmtMs(last?.p50)} unit="ms" hint={last && last.p50 == null ? '窗口内无业务请求' : 'histogram_quantile(0.5)'} series={col('p50')} color="#2563eb" demo="ops-p50" />
        <MetricCard icon={Timer} label="延迟 p95" value={fmtMs(last?.p95)} unit="ms" hint={last && last.p95 == null ? '窗口内无业务请求' : 'histogram_quantile(0.95)'} series={col('p95')} color="#2563eb" demo="ops-p95" />
        <MetricCard icon={Layers} label="进行中请求" value={last ? last.inflight : '—'} hint="http_in_flight_requests" series={col('inflight')} color="#64748b" demo="ops-inflight" />
        <MetricCard icon={Radio} label="WebSocket 连接" value={last ? last.ws : s ? s.ws_clients : '—'} hint="本实例实时推送连接" series={col('ws')} color="#2f9e44" demo="ops-ws" />
        <MetricCard icon={Cpu} label="Goroutines" value={last ? last.goroutines : s ? s.goroutines : '—'} series={col('goroutines')} color="#64748b" demo="ops-goroutines" />
        <MetricCard icon={MemoryStick} label="堆内存" value={last ? bytes(last.heap) : s ? bytes(s.heap_alloc_bytes) : '—'} hint={s ? `进程占用 ${bytes(s.sys_bytes)} · GC ${s.gc_cycles} 次` : undefined} series={col('heap')} color="#64748b" demo="ops-heap" />
        <MetricCard
          icon={HardDrive}
          label="缓存命中率"
          value={cacheRatio == null ? '—' : (cacheRatio * 100).toFixed(1)}
          unit={cacheRatio == null ? undefined : '%'}
          hint={totals ? `命中 ${totals.cacheHits} / 未命中 ${totals.cacheMisses}` : undefined}
          series={col('cacheHit')}
          color="#2f9e44"
          demo="ops-cache"
        />
        <MetricCard icon={Zap} label="实时事件发布" value={totals ? totals.events.toLocaleString() : '—'} hint={last ? `${last.eventsPerMin.toFixed(0)} 条/分钟 · Redis Pub/Sub` : undefined} series={col('eventsPerMin')} color="#ff5a36" demo="ops-events" />
        <MetricCard icon={ShoppingBag} label="订单创建" value={totals ? totals.orders.toLocaleString() : '—'} hint={totals ? `状态流转 ${totals.transitions} 次` : undefined} demo="ops-orders" />
        <MetricCard icon={Bot} label="AI 工具调用" value={totals ? totals.aiTools.toLocaleString() : '—'} hint={totals ? `对话 ${totals.aiTurns} 轮 · 限流拦截 ${totals.rateLimited}` : undefined} demo="ops-ai" />
      </div>

      <Panel title="依赖服务" description="由 /api/v1/ops/status 实时探测" className="mt-4">
        {s ? (
          <div className="grid gap-3 md:grid-cols-3" data-demo="ops-dependencies">
            {s.dependencies.map((d) => (
              <DependencyCard key={d.name} d={d} />
            ))}
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-32 rounded-xl" />
            ))}
          </div>
        )}
      </Panel>

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_440px]">
        <div className="space-y-4">
          <Panel title="健康探针 & 实例信息" description="Kubernetes liveness / readiness 使用同一组端点">
            <div className="grid gap-2 sm:grid-cols-3" data-demo="ops-probes">
              <ProbeBadge path="/healthz" r={probes.healthz} demo="ops-probe-healthz" />
              <ProbeBadge path="/readyz" r={probes.readyz} demo="ops-probe-readyz" />
              <ProbeBadge path="/metrics" r={probes.metrics} demo="ops-probe-metrics" />
            </div>
            {s ? (
              <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2.5 text-xs md:grid-cols-4" data-demo="ops-instance">
                {[
                  ['服务', s.service],
                  ['版本', `v${s.version}`],
                  ['Commit', s.commit],
                  ['Go', s.go_version.replace(/^go/, '')],
                  ['主机名', s.hostname],
                  ['PID', String(s.pid)],
                  ['运行时长', duration(s.uptime_seconds)],
                  ['启动于', dateTime(s.started_at)],
                ].map(([k, v]) => (
                  <div key={k} className="min-w-0">
                    <dt className="text-slate-400">{k}</dt>
                    <dd className="num truncate font-mono font-medium text-slate-800" title={v}>
                      {v}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <Skeleton className="mt-4 h-20 rounded-lg" />
            )}
            {s?.draining && (
              <div className="mt-3 flex items-center gap-2 rounded-md bg-saffron-50 px-2.5 py-1.5 text-xs text-saffron-700">
                <ShieldCheck className="size-3.5" /> 实例正在优雅下线（readyz 已返回 503，等待存量请求结束）
              </div>
            )}
          </Panel>
          <RouteTable samples={latest} />
        </div>
        <Topology replicas={s ? `本机实例 · ${s.hostname.split('.')[0]}` : ''} />
      </div>
    </div>
  )
}
