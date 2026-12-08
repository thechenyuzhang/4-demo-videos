export function yuan(cents: number | null | undefined, digits = 2): string {
  const v = (cents ?? 0) / 100
  return '¥' + v.toLocaleString('zh-CN', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

export function compactYuan(cents: number): string {
  const v = cents / 100
  if (v >= 10000) return '¥' + (v / 10000).toFixed(1) + '万'
  return '¥' + v.toLocaleString('zh-CN', { maximumFractionDigits: 0 })
}

export function clock(iso: string | null | undefined): string {
  if (!iso) return '--:--'
  const d = new Date(iso)
  return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
}

export function dateTime(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  const today = new Date()
  const sameDay = d.toDateString() === today.toDateString()
  const y = new Date(today)
  y.setDate(today.getDate() - 1)
  const prefix = sameDay ? '今天' : d.toDateString() === y.toDateString() ? '昨天' : `${d.getMonth() + 1}月${d.getDate()}日`
  return `${prefix} ${clock(iso)}`
}

/** "刚刚" / "3 分钟" / "1 小时 5 分" elapsed since iso, relative to now (ms). */
export function elapsed(iso: string, now: number): string {
  const s = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 1000))
  if (s < 45) return '刚刚'
  const m = Math.floor(s / 60)
  if (m < 60) return `${Math.max(1, m)} 分钟`
  const h = Math.floor(m / 60)
  return `${h} 小时 ${m % 60} 分`
}

export function minutesUntil(iso: string | null | undefined, now: number): number | null {
  if (!iso) return null
  return Math.round((new Date(iso).getTime() - now) / 60000)
}

export function duration(seconds: number): string {
  const d = Math.floor(seconds / 86400)
  const h = Math.floor((seconds % 86400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = Math.floor(seconds % 60)
  if (d > 0) return `${d}天 ${h}小时`
  if (h > 0) return `${h}小时 ${m}分`
  if (m > 0) return `${m}分 ${s}秒`
  return `${s}秒`
}

export function bytes(n: number): string {
  if (n >= 1 << 30) return (n / (1 << 30)).toFixed(1) + ' GB'
  if (n >= 1 << 20) return (n / (1 << 20)).toFixed(1) + ' MB'
  if (n >= 1 << 10) return (n / (1 << 10)).toFixed(0) + ' KB'
  return n + ' B'
}

export function pct(delta: number): string {
  const sign = delta > 0 ? '+' : ''
  return `${sign}${(delta * 100).toFixed(0)}%`
}

export const paymentLabel: Record<string, string> = { campus_card: '校园卡', qr: '扫码支付' }

export const statusMeta: Record<string, { label: string; dot: string; chip: string }> = {
  placed: { label: '新订单', dot: 'bg-tomato', chip: 'bg-tomato-50 text-tomato-700 ring-tomato/20' },
  accepted: { label: '已接单', dot: 'bg-saffron', chip: 'bg-saffron-50 text-saffron-700 ring-saffron/30' },
  preparing: { label: '制作中', dot: 'bg-sky-500', chip: 'bg-sky-50 text-sky-700 ring-sky-500/20' },
  ready: { label: '待取餐', dot: 'bg-basil', chip: 'bg-basil-50 text-basil-700 ring-basil/20' },
  completed: { label: '已完成', dot: 'bg-slate-400', chip: 'bg-slate-100 text-slate-600 ring-slate-400/20' },
  rejected: { label: '已拒单', dot: 'bg-rose-500', chip: 'bg-rose-50 text-rose-700 ring-rose-500/20' },
  cancelled: { label: '已取消', dot: 'bg-slate-300', chip: 'bg-slate-100 text-slate-500 ring-slate-300/30' },
}

/** Text colour for a wait level badge (fast / normal / busy / closed). */
export function waitTone(level?: string) {
  switch (level) {
    case 'fast':
      return 'text-basil'
    case 'normal':
      return 'text-saffron-700'
    case 'busy':
      return 'text-tomato'
    default:
      return 'text-slate-400'
  }
}
