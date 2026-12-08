import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Clock, Flame, MapPin, Megaphone, Minus, Plus, RotateCcw, Save, Star, Timer, Users } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { FoodImage, PageHeader, Panel } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useToggleOpen } from '@/hooks/mutations'
import { useStore } from '@/hooks/queries'
import { api } from '@/lib/api'
import { waitTone } from '@/lib/format'
import type { Merchant } from '@/lib/types'
import { cn } from '@/lib/utils'

/** Mirrors domain.Kitchen.WaitMinutes in the Go API: batches of `capacity`, each `avgPrep` minutes. */
function estimateWait(queue: number, capacity: number, avgPrep: number): number {
  const c = Math.max(1, capacity)
  const p = Math.max(1, avgPrep)
  return (Math.floor(Math.max(0, queue) / c) + 1) * p
}

function level(minutes: number, open: boolean) {
  if (!open) return { key: 'closed', label: '休息中' }
  if (minutes <= 10) return { key: 'fast', label: '出餐快' }
  if (minutes <= 20) return { key: 'normal', label: '正常' }
  return { key: 'busy', label: '较忙' }
}

function Stepper({
  value,
  onChange,
  min,
  max,
  unit,
  demo,
}: {
  value: number
  onChange: (v: number) => void
  min: number
  max: number
  unit: string
  demo: string
}) {
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v)))
  return (
    <div className="flex items-center gap-1">
      <Button type="button" size="icon-sm" variant="outline" onClick={() => onChange(clamp(value - 1))} disabled={value <= min} data-demo={`${demo}-dec`}>
        <Minus />
      </Button>
      <div className="relative">
        <Input
          type="number"
          min={min}
          max={max}
          value={value}
          onChange={(e) => {
            const v = Number(e.target.value)
            if (Number.isFinite(v)) onChange(clamp(v))
          }}
          className="num h-7 w-16 pr-7 text-center font-semibold"
          data-demo={demo}
        />
        <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[11px] text-slate-400">{unit}</span>
      </div>
      <Button type="button" size="icon-sm" variant="outline" onClick={() => onChange(clamp(value + 1))} disabled={value >= max} data-demo={`${demo}-inc`}>
        <Plus />
      </Button>
    </div>
  )
}

/** Visualises the kitchen queue as batches of `capacity` orders. */
function BatchViz({ queue, capacity, avgPrep }: { queue: number; capacity: number; avgPrep: number }) {
  const batches = Math.floor(queue / capacity) + 1
  const shown = Math.min(batches, 6)
  return (
    <div className="space-y-1.5" data-demo="store-batches">
      {Array.from({ length: shown }, (_, b) => {
        const start = b * capacity
        const filled = Math.max(0, Math.min(capacity, queue - start))
        const isNew = b === batches - 1
        return (
          <div key={b} className="flex items-center gap-2">
            <span className="num w-14 shrink-0 text-[11px] text-slate-400">
              {b * avgPrep}–{(b + 1) * avgPrep} 分
            </span>
            <div className="flex flex-wrap gap-1">
              {Array.from({ length: capacity }, (_slot, i) => {
                const isQueued = i < filled
                const isMine = isNew && i === filled
                return (
                  <span
                    key={i}
                    className={cn(
                      'size-3.5 rounded-[3px]',
                      isQueued ? 'bg-slate-400' : isMine ? 'animate-pulse bg-tomato ring-2 ring-tomato/30' : 'bg-slate-100 ring-1 ring-slate-200 ring-inset',
                    )}
                  />
                )
              })}
            </div>
          </div>
        )
      })}
      {batches > shown && <p className="pl-16 text-[11px] text-slate-400">… 还有 {batches - shown} 批</p>}
      <div className="flex items-center gap-3 pt-1 pl-16 text-[11px] text-slate-500">
        <span className="flex items-center gap-1">
          <span className="size-2.5 rounded-[2px] bg-slate-400" /> 排队中
        </span>
        <span className="flex items-center gap-1">
          <span className="size-2.5 rounded-[2px] bg-tomato" /> 新订单
        </span>
        <span className="flex items-center gap-1">
          <span className="size-2.5 rounded-[2px] bg-slate-100 ring-1 ring-slate-200 ring-inset" /> 空闲灶位
        </span>
      </div>
    </div>
  )
}

function ShopCardPreview({ m, draft, wait }: { m: Merchant; draft: { is_open: boolean; notice: string }; wait: number }) {
  const lv = level(wait, draft.is_open)
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" data-demo="store-card-preview">
      <div className="relative h-28">
        <FoodImage src={m.banner} alt={m.name} className="h-full w-full" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
        {!draft.is_open && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/55 text-sm font-semibold text-white">休息中 · 暂停接单</div>
        )}
        <div className="absolute bottom-2 left-3 flex items-center gap-2">
          <FoodImage src={m.logo} alt={m.name + ' logo'} className="size-10 rounded-xl ring-2 ring-white" />
          <div className="text-white">
            <div className="text-sm font-semibold drop-shadow">{m.name}</div>
            <div className="flex items-center gap-1 text-[11px] text-white/85">
              <MapPin className="size-3" /> {m.location}
            </div>
          </div>
        </div>
      </div>
      <div className="space-y-2 p-3">
        <div className="flex items-center gap-3 text-xs text-slate-600">
          <span className="flex items-center gap-1">
            <Star className="size-3.5 fill-saffron text-saffron" />
            <b className="num text-slate-900">{m.rating.toFixed(1)}</b>
          </span>
          <span className="num">月售 {m.monthly_sales.toLocaleString()}</span>
          <span className={cn('ml-auto flex items-center gap-1 font-semibold', draft.is_open ? waitTone(lv.key) : 'text-slate-400')}>
            <Timer className="size-3.5" />
            {draft.is_open ? <span className="num">约 {wait} 分钟</span> : '暂停营业'}
          </span>
        </div>
        <div className="flex flex-wrap gap-1">
          {m.tags.slice(0, 4).map((t) => (
            <span key={t} className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
              {t}
            </span>
          ))}
        </div>
        {draft.notice && (
          <div className="flex gap-1.5 rounded-lg bg-saffron-50 px-2.5 py-2 text-xs text-saffron-700">
            <Megaphone className="mt-0.5 size-3.5 shrink-0" />
            <span className="line-clamp-2">{draft.notice}</span>
          </div>
        )}
      </div>
    </div>
  )
}

type Draft = { prep_capacity: number; avg_prep_minutes: number; notice: string }
const toDraft = (m: Merchant): Draft => ({ prep_capacity: m.prep_capacity, avg_prep_minutes: m.avg_prep_minutes, notice: m.notice })

export default function StorePage() {
  const store = useStore()
  if (!store.data) {
    return (
      <div className="p-6">
        <PageHeader title="门店设置" />
        <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
          <Skeleton className="h-[460px] rounded-xl" />
          <Skeleton className="h-[460px] rounded-xl" />
        </div>
      </div>
    )
  }
  return <StoreEditor key={store.data.id} m={store.data} />
}

function StoreEditor({ m }: { m: Merchant }) {
  const qc = useQueryClient()
  const toggleOpen = useToggleOpen()
  const [draft, setDraft] = useState<Draft>(() => toDraft(m))

  const save = useMutation({
    mutationFn: () => api.updateStore(draft),
    onSuccess: (s) => {
      qc.setQueryData(['store'], s)
      setDraft(toDraft(s))
      toast.success('门店设置已保存', { description: `学生端预计等待已更新为 ${s.wait_minutes} 分钟` })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const dirty = draft.prep_capacity !== m.prep_capacity || draft.avg_prep_minutes !== m.avg_prep_minutes || draft.notice !== m.notice
  const queue = m.queue_length
  const wait = estimateWait(queue, draft.prep_capacity, draft.avg_prep_minutes)
  const currentWait = estimateWait(queue, m.prep_capacity, m.avg_prep_minutes)
  const lv = level(wait, m.is_open)
  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch })

  return (
    <div className="p-6" data-demo="store-page">
      <PageHeader title="门店设置" description="调整出餐能力与公告，学生端的预计等待时间会实时重新计算" />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-5">
          <Panel bodyClassName="p-0">
            <div className="flex items-center gap-4 px-5 py-4">
              <div
                className={cn(
                  'flex size-11 items-center justify-center rounded-xl',
                  m.is_open ? 'bg-basil-50 text-basil' : 'bg-slate-100 text-slate-400',
                )}
              >
                <Flame className="size-5" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  营业状态
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-[11px] font-medium',
                      m.is_open ? 'bg-basil-50 text-basil-700' : 'bg-slate-100 text-slate-500',
                    )}
                  >
                    {m.is_open ? '营业中' : '已暂停'}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  营业时间 {m.open_time}–{m.close_time} · 暂停后学生端显示「休息中」，不再接收新订单（已有订单照常制作）
                </p>
              </div>
              <Switch
                checked={m.is_open}
                disabled={toggleOpen.isPending}
                onCheckedChange={(v) => toggleOpen.mutate(v)}
                className="scale-125 data-checked:bg-basil"
                data-demo="store-open"
              />
            </div>
          </Panel>

          <Panel title="出餐能力" description="后厨按批次并行制作：每批最多同时做「出餐能力」单，每批耗时「平均出餐时间」">
            <div className="space-y-6">
              <div className="grid items-center gap-3 sm:grid-cols-[180px_1fr_auto]">
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-medium text-slate-800">
                    <Users className="size-4 text-slate-400" /> 出餐能力
                  </div>
                  <p className="text-xs text-slate-500">同时制作的订单数</p>
                </div>
                <Slider
                  min={1}
                  max={20}
                  step={1}
                  value={[draft.prep_capacity]}
                  onValueChange={([v]) => set({ prep_capacity: v })}
                  data-demo="store-capacity-slider"
                />
                <Stepper value={draft.prep_capacity} onChange={(v) => set({ prep_capacity: v })} min={1} max={20} unit="单" demo="store-capacity" />
              </div>
              <div className="grid items-center gap-3 sm:grid-cols-[180px_1fr_auto]">
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-medium text-slate-800">
                    <Clock className="size-4 text-slate-400" /> 平均出餐时间
                  </div>
                  <p className="text-xs text-slate-500">每一批的制作时长</p>
                </div>
                <Slider
                  min={1}
                  max={60}
                  step={1}
                  value={[draft.avg_prep_minutes]}
                  onValueChange={([v]) => set({ avg_prep_minutes: v })}
                  data-demo="store-prep-slider"
                />
                <Stepper value={draft.avg_prep_minutes} onChange={(v) => set({ avg_prep_minutes: v })} min={1} max={60} unit="分" demo="store-prep-minutes" />
              </div>
            </div>
          </Panel>

          <Panel title="门店公告" description="显示在学生端店铺页顶部，最多 80 字">
            <Textarea
              value={draft.notice}
              maxLength={80}
              rows={3}
              onChange={(e) => set({ notice: e.target.value })}
              placeholder="例如：午高峰请提前预约，到窗口报取餐码即可"
              className="resize-none"
              data-demo="store-notice"
            />
            <div className="num mt-1 text-right text-[11px] text-slate-400">{draft.notice.length}/80</div>
          </Panel>

          <div className="flex items-center justify-end gap-2">
            {dirty && <span className="mr-auto text-xs text-saffron-700">有未保存的修改</span>}
            <Button
              variant="outline"
              disabled={!dirty || save.isPending}
              onClick={() => setDraft(toDraft(m))}
              data-demo="store-reset"
            >
              <RotateCcw /> 还原
            </Button>
            <Button disabled={!dirty || save.isPending} onClick={() => save.mutate()} className="min-w-28" data-demo="store-save">
              <Save /> {save.isPending ? '保存中…' : '保存设置'}
            </Button>
          </div>
        </div>

        <div className="space-y-5">
          <Panel title="实时预估" description="按当前厨房队列计算，与学生端一致">
            <div className="rounded-xl bg-ink p-4 text-white" data-demo="store-wait-preview" data-wait={wait}>
              <div className="text-xs text-slate-400">新订单预计等待</div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className={cn('num text-4xl font-bold tracking-tight', m.is_open ? (lv.key === 'busy' ? 'text-tomato' : lv.key === 'normal' ? 'text-saffron' : 'text-[#5ad17a]') : 'text-slate-500')}>
                  {wait}
                </span>
                <span className="text-sm text-slate-300">分钟</span>
                {wait !== currentWait && (
                  <span className={cn('num ml-auto rounded-md px-1.5 py-0.5 text-xs font-medium', wait < currentWait ? 'bg-basil/20 text-[#5ad17a]' : 'bg-tomato/20 text-tomato')}>
                    {wait < currentWait ? '↓' : '↑'} {Math.abs(wait - currentWait)} 分钟
                  </span>
                )}
              </div>
              <div className="num mt-3 rounded-lg bg-white/5 px-3 py-2 font-mono text-[11px] leading-relaxed text-slate-300">
                ( ⌊ 排队 {queue} ÷ 能力 {draft.prep_capacity} ⌋ + 1 ) × {draft.avg_prep_minutes} 分 = <b className="text-white">{wait} 分钟</b>
              </div>
            </div>
            <div className="mt-4">
              <BatchViz queue={queue} capacity={draft.prep_capacity} avgPrep={draft.avg_prep_minutes} />
            </div>
          </Panel>

          <Panel title="学生端店铺卡片" description="保存后实时推送到所有在线学生">
            <ShopCardPreview m={m} draft={{ is_open: m.is_open, notice: draft.notice }} wait={wait} />
          </Panel>
        </div>
      </div>
    </div>
  )
}
