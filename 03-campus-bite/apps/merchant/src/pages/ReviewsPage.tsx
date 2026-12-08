import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MessageSquareReply, MessagesSquare, Pencil, Send, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { EmptyState, PageHeader, Panel, Stars } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { api } from '@/lib/api'
import { dateTime } from '@/lib/format'
import { useRealtime } from '@/lib/realtime'
import type { Review, ReviewsResponse, ReviewSummary } from '@/lib/types'
import { cn } from '@/lib/utils'

type Filter = 'all' | 'unreplied' | 'low'

const TEMPLATES = [
  { label: '感谢好评', text: '谢谢同学的认可～我们会继续保持，欢迎常来！' },
  { label: '暗号福利', text: '感谢好评！下次来报暗号「食刻」送小菜一份 😄' },
  { label: '口味改进', text: '收到反馈啦，后厨会注意口味的稳定，期待你再来～' },
  { label: '出餐慢致歉', text: '抱歉让你久等了！高峰期我们会再加一位师傅，争取出餐更快。' },
]
const NEGATIVE = new Set(['偏咸', '偏油', '等太久'])

function suggest(r: Review): string {
  if (r.rating <= 2) return r.tags.includes('等太久') ? TEMPLATES[3].text : TEMPLATES[2].text
  if (r.rating === 3) return TEMPLATES[2].text
  return TEMPLATES[0].text
}

function Summary({ s }: { s: ReviewSummary }) {
  const max = Math.max(1, ...Object.values(s.distribution))
  const good = ((s.distribution['5'] ?? 0) + (s.distribution['4'] ?? 0)) / Math.max(1, s.count)
  return (
    <Panel className="lg:sticky lg:top-4" bodyClassName="space-y-5">
      <div className="flex items-center gap-4" data-demo="reviews-summary">
        <div>
          <div className="num text-4xl font-bold tracking-tight text-slate-900">{s.average.toFixed(1)}</div>
          <Stars value={s.average} size={14} className="mt-1" />
        </div>
        <div className="ml-auto grid grid-cols-2 gap-3 text-center">
          <div>
            <div className="num text-lg font-semibold text-slate-900">{Math.round(good * 100)}%</div>
            <div className="text-[11px] text-slate-500">好评率</div>
          </div>
          <div>
            <div className={cn('num text-lg font-semibold', s.unreplied ? 'text-tomato' : 'text-slate-900')} data-demo="reviews-unreplied-count">
              {s.unreplied}
            </div>
            <div className="text-[11px] text-slate-500">待回复</div>
          </div>
        </div>
      </div>
      <div className="space-y-1.5">
        {[5, 4, 3, 2, 1].map((k) => {
          const n = s.distribution[String(k)] ?? 0
          return (
            <div key={k} className="flex items-center gap-2 text-xs">
              <span className="num w-6 text-slate-500">{k}★</span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-saffron" style={{ width: `${(n / max) * 100}%` }} />
              </div>
              <span className="num w-8 text-right text-slate-600">{n}</span>
            </div>
          )
        })}
        <div className="num pt-1 text-right text-[11px] text-slate-400">共 {s.count} 条评价</div>
      </div>
      <div>
        <div className="mb-2 text-xs font-medium text-slate-500">大家都在说</div>
        <div className="flex flex-wrap gap-1.5">
          {s.top_tags.map((t) => (
            <span
              key={t.tag}
              className={cn(
                'rounded-full px-2 py-0.5 text-[11px] ring-1 ring-inset',
                NEGATIVE.has(t.tag) ? 'bg-rose-50 text-rose-700 ring-rose-200' : 'bg-basil-50 text-basil-700 ring-basil/20',
              )}
            >
              {t.tag} <span className="num opacity-60">{t.count}</span>
            </span>
          ))}
        </div>
      </div>
    </Panel>
  )
}

function ReviewCard({ r, fresh }: { r: Review; fresh: boolean }) {
  const qc = useQueryClient()
  const [editing, setEditing] = useState(!r.reply)
  const [text, setText] = useState(r.reply)
  const reply = useMutation({
    mutationFn: () => api.reply(r.id, text),
    onSuccess: (updated) => {
      for (const f of ['all', 'unreplied', 'low'] as const) {
        qc.setQueryData<ReviewsResponse>(['reviews', f], (prev) =>
          prev
            ? {
                summary: { ...prev.summary, unreplied: Math.max(0, prev.summary.unreplied - (r.reply ? 0 : 1)) },
                reviews: prev.reviews.map((x) => (x.id === updated.id ? { ...x, ...updated } : x)),
              }
            : prev,
        )
      }
      void qc.invalidateQueries({ queryKey: ['analytics'] })
      setEditing(false)
      toast.success('回复已发送', { description: `${r.user_name ?? '同学'} 会在学生端收到通知` })
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const low = r.rating <= 3

  return (
    <article
      className={cn(
        'rounded-xl border bg-white p-4 transition-shadow hover:shadow-sm',
        fresh ? 'animate-fresh border-tomato/50' : low && !r.reply ? 'border-rose-200' : 'border-slate-200/80',
      )}
      data-demo="review-card"
      data-review-id={r.id}
      data-replied={r.reply ? 'true' : 'false'}
    >
      <header className="flex items-start gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-lg">{r.user_avatar || '🙂'}</div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-slate-900">{r.user_name ?? '匿名同学'}</span>
            <Stars value={r.rating} size={12} />
            {fresh && <span className="rounded bg-tomato px-1.5 text-[10px] font-semibold text-white">NEW</span>}
            {low && <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-600">需关注</span>}
            <span className="ml-auto shrink-0 text-xs text-slate-400">{dateTime(r.created_at)}</span>
          </div>
          {r.items && <div className="mt-0.5 truncate text-xs text-slate-400">点了：{r.items}</div>}
        </div>
      </header>
      <div className="mt-2.5 pl-12">
        {r.content && <p className="text-sm leading-relaxed text-slate-700">{r.content}</p>}
        {r.tags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {r.tags.map((t) => (
              <span
                key={t}
                className={cn('rounded px-1.5 py-0.5 text-[11px]', NEGATIVE.has(t) ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600')}
              >
                {t}
              </span>
            ))}
          </div>
        )}

        {!editing && r.reply ? (
          <div className="group mt-3 rounded-lg bg-slate-50 px-3 py-2.5" data-demo="review-reply">
            <div className="mb-0.5 flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
              <MessageSquareReply className="size-3.5" /> 商家回复 · {dateTime(r.replied_at)}
              <button
                type="button"
                onClick={() => {
                  setText(r.reply)
                  setEditing(true)
                }}
                className="ml-auto flex items-center gap-1 text-slate-400 opacity-0 transition-opacity group-hover:opacity-100 hover:text-tomato"
                data-demo="review-reply-edit"
              >
                <Pencil className="size-3" /> 修改
              </button>
            </div>
            <p className="text-sm text-slate-700">{r.reply}</p>
          </div>
        ) : (
          <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50/60 p-2.5" data-demo="review-reply-box">
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              <span className="flex items-center gap-1 text-[11px] text-slate-400">
                <Sparkles className="size-3" /> 快捷回复
              </span>
              {TEMPLATES.map((t) => (
                <button
                  type="button"
                  key={t.label}
                  onClick={() => setText(t.text)}
                  className={cn(
                    'rounded-full bg-white px-2 py-0.5 text-[11px] ring-1 ring-slate-200 transition-colors hover:text-tomato hover:ring-tomato/40',
                    text === t.text ? 'text-tomato ring-tomato/50' : 'text-slate-600',
                  )}
                  data-demo="review-template"
                  data-template={t.label}
                >
                  {t.label}
                </button>
              ))}
              {!text && (
                <button type="button" onClick={() => setText(suggest(r))} className="text-[11px] text-tomato hover:underline" data-demo="review-suggest">
                  推荐一条
                </button>
              )}
            </div>
            <Textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={200}
              rows={2}
              placeholder={low ? '诚恳回应同学的问题，说明改进措施…' : '感谢同学的好评…'}
              className="min-h-14 resize-none bg-white text-sm"
              data-demo="review-reply-input"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && text.trim()) reply.mutate()
              }}
            />
            <div className="mt-2 flex items-center justify-end gap-2">
              <span className="num mr-auto text-[11px] text-slate-400">{text.length}/200 · ⌘↵ 发送</span>
              {r.reply && (
                <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                  取消
                </Button>
              )}
              <Button size="sm" disabled={!text.trim() || reply.isPending} onClick={() => reply.mutate()} data-demo="review-reply-submit">
                <Send /> {reply.isPending ? '发送中…' : r.reply ? '更新回复' : '回复'}
              </Button>
            </div>
          </div>
        )}
      </div>
    </article>
  )
}

export default function ReviewsPage() {
  const [filter, setFilter] = useState<Filter>('all')
  const q = useQuery({
    queryKey: ['reviews', filter],
    queryFn: () => api.reviews(filter === 'unreplied' ? 'unreplied' : 'all'),
    refetchInterval: 60000,
  })
  const { subscribe } = useRealtime()
  const [fresh, setFresh] = useState<Set<number>>(new Set())

  useEffect(
    () =>
      subscribe((ev) => {
        if (ev.type !== 'review.created') return
        const id = (ev.data as Review).id
        setFresh((s) => new Set(s).add(id))
        setTimeout(
          () =>
            setFresh((s) => {
              const n = new Set(s)
              n.delete(id)
              return n
            }),
          10000,
        )
      }),
    [subscribe],
  )

  const reviews = useMemo(() => {
    const list = q.data?.reviews ?? []
    return filter === 'low' ? list.filter((r) => r.rating <= 3) : list
  }, [q.data, filter])
  const s = q.data?.summary

  const tabs: { key: Filter; label: string; count?: number }[] = [
    { key: 'all', label: '全部评价', count: s?.count },
    { key: 'unreplied', label: '待回复', count: s?.unreplied },
    { key: 'low', label: '差评 (≤3★)', count: s ? (s.distribution['1'] ?? 0) + (s.distribution['2'] ?? 0) + (s.distribution['3'] ?? 0) : undefined },
  ]

  return (
    <div className="p-6" data-demo="reviews-page">
      <PageHeader title="评价管理" description="及时回复评价能显著提升复购 — 新评价通过 WebSocket 实时推送" />
      <div className="grid items-start gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
        {s ? <Summary s={s} /> : <Skeleton className="h-96 rounded-xl" />}
        <div className="space-y-3">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1" data-demo="reviews-filter">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setFilter(t.key)}
                className={cn(
                  'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-colors',
                  filter === t.key ? 'bg-white font-medium text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800',
                )}
                data-demo={`reviews-filter-${t.key}`}
              >
                {t.label}
                {t.count !== undefined && (
                  <span
                    className={cn(
                      'num rounded-full px-1.5 text-[11px]',
                      t.key === 'unreplied' && t.count > 0 ? 'bg-tomato text-white' : 'bg-slate-200/70 text-slate-500',
                    )}
                  >
                    {t.count}
                  </span>
                )}
              </button>
            ))}
            {filter === 'all' && s && s.count > reviews.length && <span className="ml-auto pr-2 text-[11px] text-slate-400">显示最近 {reviews.length} 条</span>}
          </div>

          {q.isLoading ? (
            Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-36 rounded-xl" />)
          ) : reviews.length === 0 ? (
            <Panel>
              <EmptyState
                icon={<MessagesSquare className="size-5" />}
                title={filter === 'unreplied' ? '全部评价都已回复 🎉' : '暂无评价'}
                hint={filter === 'unreplied' ? '新评价到达时会实时出现在这里' : undefined}
              />
            </Panel>
          ) : (
            reviews.map((r) => <ReviewCard key={`${r.id}-${r.replied_at ?? ''}`} r={r} fresh={fresh.has(r.id)} />)
          )}
        </div>
      </div>
    </div>
  )
}
