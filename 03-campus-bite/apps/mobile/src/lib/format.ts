/** ¥12.50 → "12.5", ¥12.00 → "12" */
export function yuan(cents: number): string {
  const v = cents / 100;
  return Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, '');
}

/** Account balances always show two decimals (¥54.50, ¥100.00). */
export function money(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function hhmm(iso?: string | null): string {
  if (!iso) return '--:--';
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function dateLabel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((startOf(now) - startOf(d)) / 86400000);
  if (diff === 0) return `今天 ${hhmm(iso)}`;
  if (diff === 1) return `昨天 ${hhmm(iso)}`;
  return `${d.getMonth() + 1}月${d.getDate()}日 ${hhmm(iso)}`;
}

export function sales(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}

export function distance(m: number): string {
  return m >= 1000 ? `${(m / 1000).toFixed(1)}km` : `${m}m`;
}

export function greeting(): string {
  const h = new Date().getHours();
  if (h < 10) return '早上好';
  if (h < 14) return '中午好';
  if (h < 18) return '下午好';
  return '晚上好';
}

export const spicyLabel = ['不辣', '微辣', '中辣', '特辣'];
