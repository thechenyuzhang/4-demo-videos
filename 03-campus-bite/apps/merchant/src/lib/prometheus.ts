// Minimal Prometheus text-format parser + helpers to derive rates and
// histogram quantiles in the browser (like rate() / histogram_quantile()).

export interface Sample {
  name: string
  labels: Record<string, string>
  value: number
}

const LINE = /^([a-zA-Z_:][a-zA-Z0-9_:]*)(\{(.*)\})?\s+([^\s]+)/
const LABEL = /([a-zA-Z_][a-zA-Z0-9_]*)="((?:[^"\\]|\\.)*)"/g

export function parsePrometheus(text: string): Sample[] {
  const out: Sample[] = []
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const m = LINE.exec(line)
    if (!m) continue
    const labels: Record<string, string> = {}
    if (m[3]) {
      for (const lm of m[3].matchAll(LABEL)) labels[lm[1]] = lm[2].replace(/\\"/g, '"')
    }
    const value = m[4] === '+Inf' ? Infinity : Number(m[4])
    if (!Number.isNaN(value)) out.push({ name: m[1], labels, value })
  }
  return out
}

export type Filter = (labels: Record<string, string>) => boolean

export function sum(samples: Sample[], name: string, filter: Filter = () => true): number {
  let s = 0
  for (const x of samples) if (x.name === name && filter(x.labels)) s += x.value
  return s
}

export function first(samples: Sample[], name: string): number {
  return samples.find((x) => x.name === name)?.value ?? 0
}

/** Sum histogram buckets by `le` (optionally filtered), returning sorted [le, count] pairs. */
export function buckets(samples: Sample[], name: string, filter: Filter = () => true): [number, number][] {
  const by = new Map<number, number>()
  for (const x of samples) {
    if (x.name !== name + '_bucket' || !filter(x.labels)) continue
    const le = x.labels.le === '+Inf' ? Infinity : Number(x.labels.le)
    by.set(le, (by.get(le) ?? 0) + x.value)
  }
  return [...by.entries()].sort((a, b) => a[0] - b[0])
}

/** histogram_quantile over the delta of two cumulative bucket snapshots. */
export function quantile(q: number, prev: [number, number][], cur: [number, number][]): number | null {
  const delta = cur.map(([le, c]) => {
    const p = prev.find(([ple]) => ple === le)?.[1] ?? 0
    return [le, Math.max(0, c - p)] as [number, number]
  })
  const total = delta.length ? delta[delta.length - 1][1] : 0
  if (total <= 0) return null
  const rank = q * total
  let prevLe = 0
  let prevCount = 0
  for (const [le, count] of delta) {
    if (count >= rank) {
      if (le === Infinity) return prevLe
      const inBucket = count - prevCount
      if (inBucket <= 0) return le
      return prevLe + (le - prevLe) * ((rank - prevCount) / inBucket)
    }
    prevLe = le
    prevCount = count
  }
  return prevLe
}
