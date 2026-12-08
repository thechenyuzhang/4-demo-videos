import { Sparkles, Heart, Users, Flame, Compass, UserCheck, Zap } from "lucide-react";
import type { Why } from "@/lib/types";
import { cn } from "@/lib/utils";

const ICONS = { interest: Sparkles, similar: Heart, circle: Users, trending: Flame, explore: Compass, following: UserCheck, fresh: Zap } as const;

/** "为什么推荐" explanation chip rendered on top of a card cover. */
export function WhyChip({ why, className }: { why: Why; className?: string }) {
  const Icon = ICONS[why.kind] ?? Sparkles;
  return (
    <span
      data-demo="why-chip"
      title="为什么推荐给你"
      className={cn(
        "inline-flex max-w-full items-center gap-1 truncate rounded-full bg-white/85 px-2 py-[3px] text-[10.5px] font-bold text-ink shadow-[0_4px_12px_-4px_rgb(28_21_38/0.35)] backdrop-blur-md",
        className,
      )}
    >
      <Icon className={cn("size-3 shrink-0", why.kind === "explore" ? "text-violet" : why.kind === "trending" ? "text-orange" : "text-pink")} strokeWidth={2.6} />
      <span className="truncate">{why.label}</span>
    </span>
  );
}
