import { cn } from "@/lib/utils";

export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 select-none", className)}>
      <span className="relative grid size-9 place-items-center rounded-[14px] bg-candy-animated shadow-[var(--shadow-glow)]">
        <svg viewBox="0 0 24 24" className="size-5 text-white" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round">
          <path d="M3 12c2-5 4-5 6 0s4 5 6 0 4-5 6 0" />
        </svg>
      </span>
      {!compact && (
        <span className="font-display text-[22px] font-extrabold tracking-tight text-ink">
          同频<span className="text-candy">Vibe</span>
        </span>
      )}
    </span>
  );
}
