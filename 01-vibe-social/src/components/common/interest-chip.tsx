import Link from "next/link";
import { cn } from "@/lib/utils";
import { interestOf } from "@/lib/interests";

/** Sticker-like tag chip with emoji and a per-interest pastel hue. */
export function InterestChip({
  tag,
  href,
  size = "md",
  active,
  className,
}: {
  tag: string;
  href?: string;
  size?: "sm" | "md";
  active?: boolean;
  className?: string;
}) {
  const i = interestOf(tag);
  const hue = i?.hue ?? 265;
  const style = active
    ? undefined
    : ({ backgroundColor: `oklch(0.96 0.04 ${hue})`, color: `oklch(0.42 0.14 ${hue})` } as React.CSSProperties);
  const cls = cn(
    "inline-flex items-center gap-1 rounded-full font-semibold whitespace-nowrap shadow-[var(--shadow-sticker)] transition-transform hover:-translate-y-px",
    size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-3 py-1 text-xs",
    active && "bg-candy text-white",
    className,
  );
  const content = (
    <>
      <span aria-hidden>{i?.emoji ?? "#"}</span>
      {tag}
    </>
  );
  return href ? (
    <Link href={href} className={cls} style={style}>
      {content}
    </Link>
  ) : (
    <span className={cls} style={style}>
      {content}
    </span>
  );
}
