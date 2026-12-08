"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { Bell, Heart, MessageCircle, Star, UserPlus, Sparkles, PenLine } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useRealtimeContext } from "@/components/realtime/realtime-provider";
import { UserAvatar } from "@/components/common/user-avatar";
import { cn, timeAgo } from "@/lib/utils";

const ICON: Record<string, { icon: typeof Heart; cls: string }> = {
  like: { icon: Heart, cls: "bg-pink text-white" },
  save: { icon: Star, cls: "bg-lemon text-ink" },
  comment: { icon: MessageCircle, cls: "bg-sky text-white" },
  follow: { icon: UserPlus, cls: "bg-violet text-white" },
  post: { icon: PenLine, cls: "bg-orange text-white" },
  join: { icon: Sparkles, cls: "bg-mint text-white" },
};

export function NotificationBell({ variant = "nav" }: { variant?: "nav" | "icon" }) {
  const { notifications, unreadNotifications, markAllRead } = useRealtimeContext();
  const suffix = variant === "icon" ? "-mobile" : "";
  return (
    <Popover onOpenChange={(open) => !open && unreadNotifications > 0 && markAllRead()}>
      <PopoverTrigger asChild>
        <button
          data-demo={`notification-bell${suffix}`}
          className={cn(
            "group relative flex items-center gap-3 rounded-2xl text-[15px] font-semibold text-ink-soft transition-colors hover:text-ink",
            variant === "nav" ? "w-full px-3 py-2.5 hover:bg-white/70 xl:justify-start justify-center" : "size-10 justify-center rounded-full bg-white shadow-[var(--shadow-sticker)]",
          )}
          aria-label="通知"
        >
          <span className="relative">
            <motion.span
              key={unreadNotifications}
              animate={unreadNotifications ? { rotate: [0, -18, 14, -8, 0] } : {}}
              transition={{ duration: 0.6 }}
              className="block"
            >
              <Bell className="size-[22px]" strokeWidth={2.2} />
            </motion.span>
            <AnimatePresence>
              {unreadNotifications > 0 && (
                <motion.span
                  data-demo={`notification-count${suffix}`}
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  exit={{ scale: 0 }}
                  className="absolute -top-2 -right-2.5 grid min-w-[18px] place-items-center rounded-full bg-pink px-1 text-[10px] font-bold leading-[18px] text-white ring-2 ring-canvas"
                >
                  {unreadNotifications > 99 ? "99+" : unreadNotifications}
                </motion.span>
              )}
            </AnimatePresence>
          </span>
          {variant === "nav" && <span className="hidden xl:inline">通知</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent
        side={variant === "icon" ? "bottom" : "right"}
        align={variant === "icon" ? "end" : "start"}
        className="w-[min(380px,calc(100vw-24px))] rounded-3xl border-0 p-0 shadow-[var(--shadow-lift)]"
        data-demo="notification-panel"
      >
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <p className="font-display text-lg font-bold">通知</p>
          <span className="text-xs text-ink-faint">实时推送 · SSE</span>
        </div>
        <div className="max-h-[440px] overflow-y-auto px-2 pb-2">
          {notifications.length === 0 && <p className="px-4 py-10 text-center text-sm text-ink-faint">还没有通知，去和大家互动吧 ✨</p>}
          {notifications.map((n) => {
            const meta = ICON[n.type] ?? ICON.join;
            const Icon = meta.icon;
            const inner = (
              <div className={cn("flex gap-3 rounded-2xl px-3 py-2.5 transition-colors hover:bg-muted/70", !n.read && "bg-accent/60")}>
                <span className="relative">
                  {n.actor ? <UserAvatar src={n.actor.avatar} name={n.actor.name} size={40} /> : <span className="grid size-10 place-items-center rounded-full bg-candy text-white">✨</span>}
                  <span className={cn("absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full ring-2 ring-white", meta.cls)}>
                    <Icon className="size-3" strokeWidth={2.6} />
                  </span>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-[13px] leading-snug text-ink">{n.text}</p>
                  <p className="mt-0.5 text-[11px] text-ink-faint">{timeAgo(n.createdAt)}</p>
                </div>
                {!n.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-pink" />}
              </div>
            );
            return n.href ? (
              <Link key={n.id} href={n.href}>
                {inner}
              </Link>
            ) : (
              <div key={n.id}>{inner}</div>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
