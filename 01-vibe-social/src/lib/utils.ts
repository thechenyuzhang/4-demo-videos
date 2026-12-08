import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const rtf = new Intl.RelativeTimeFormat("zh-CN", { numeric: "auto" });

/** "3 分钟前" style relative time. */
export function timeAgo(date: Date | number | string): string {
  const t = typeof date === "object" ? date.getTime() : new Date(date).getTime();
  const diff = (t - Date.now()) / 1000;
  const abs = Math.abs(diff);
  if (abs < 45) return "刚刚";
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  if (abs < 86400 * 7) return rtf.format(Math.round(diff / 86400), "day");
  const d = new Date(t);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

export function compactNumber(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1).replace(/\.0$/, "")}w`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(n);
}

/** Normalise a hashtag: strip any leading/trailing "#", full-width "＃" and whitespace (LLMs sometimes emit "##tag"). */
export function cleanTag(tag: string) {
  return tag.replace(/^[\s#＃]+|[\s#＃]+$/g, "");
}
