import { Star } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { assetUrl } from '@/lib/config'
import { statusMeta } from '@/lib/format'
import { cn } from '@/lib/utils'

const FALLBACK_GRADIENTS = [
  'from-tomato/80 to-saffron/80',
  'from-saffron/80 to-basil/70',
  'from-basil/70 to-sky-400/70',
  'from-rose-400/80 to-tomato/80',
]
const FOOD_EMOJI = ['🍜', '🍛', '🥗', '🧋', '🍢', '🥟', '🌶️', '🍚']

function hash(s: string): number {
  let h = 0
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h
}

/** Food photo served by the API, with a gradient + emoji fallback while images are missing. */
export function FoodImage({ src, alt, className, emoji }: { src?: string | null; alt: string; className?: string; emoji?: string }) {
  const [failed, setFailed] = useState(false)
  // Some fields (e.g. merchant.logo) hold an emoji rather than an asset path.
  const isEmoji = !!src && !/^(\/|https?:)/.test(src)
  const url = isEmoji ? undefined : assetUrl(src)
  const h = hash(alt)
  if (!url || failed) {
    return (
      <div
        aria-label={alt}
        className={cn(
          'flex items-center justify-center bg-gradient-to-br text-white/95',
          FALLBACK_GRADIENTS[h % FALLBACK_GRADIENTS.length],
          className,
        )}
      >
        <span className="text-[min(2rem,60%)] drop-shadow-sm">{emoji ?? (isEmoji ? src : FOOD_EMOJI[h % FOOD_EMOJI.length])}</span>
      </div>
    )
  }
  return <img src={url} alt={alt} loading="lazy" onError={() => setFailed(true)} className={cn('object-cover', className)} />
}

export function Stars({ value, size = 14, className }: { value: number; size?: number; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-0.5', className)} aria-label={`${value} 星`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          style={{ width: size, height: size }}
          className={i <= Math.round(value) ? 'fill-saffron text-saffron' : 'fill-slate-200 text-slate-200'}
        />
      ))}
    </span>
  )
}

export function StatusChip({ status, className }: { status: string; className?: string }) {
  const m = statusMeta[status] ?? statusMeta.completed
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset', m.chip, className)}>
      <span className={cn('size-1.5 rounded-full', m.dot)} />
      {m.label}
    </span>
  )
}

export function EmptyState({ icon, title, hint, className }: { icon: ReactNode; title: string; hint?: string; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-2 py-10 text-center', className)}>
      <div className="flex size-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">{icon}</div>
      <p className="text-sm font-medium text-slate-600">{title}</p>
      {hint && <p className="max-w-56 text-xs text-slate-400">{hint}</p>}
    </div>
  )
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Panel({ title, description, action, children, className, bodyClassName }: {
  title?: ReactNode
  description?: ReactNode
  action?: ReactNode
  children: ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <section className={cn('rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgb(15_23_42/0.04)]', className)}>
      {(title || action) && (
        <header className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3">
          <div>
            {title && <h2 className="text-sm font-semibold text-slate-800">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={cn('p-4', bodyClassName)}>{children}</div>
    </section>
  )
}
