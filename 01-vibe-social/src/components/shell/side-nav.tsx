"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { Compass, Users, HeartHandshake, MessageCircle, Search, Plus, LogOut } from "lucide-react";
import { Logo } from "@/components/common/logo";
import { UserAvatar } from "@/components/common/user-avatar";
import { useRealtimeContext } from "@/components/realtime/realtime-provider";
import { NotificationBell } from "./notification-bell";
import { logout } from "@/app/actions";
import { cn } from "@/lib/utils";

export const NAV = [
  { href: "/", label: "发现", icon: Compass, demo: "nav-home" },
  { href: "/circles", label: "兴趣圈", icon: Users, demo: "nav-circles" },
  { href: "/match", label: "找搭子", icon: HeartHandshake, demo: "nav-match" },
  { href: "/messages", label: "私信", icon: MessageCircle, demo: "nav-messages" },
  { href: "/search", label: "搜索", icon: Search, demo: "nav-search" },
];

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function SideNav() {
  const pathname = usePathname();
  const { me, unreadDM, connected } = useRealtimeContext();
  return (
    <aside className="sticky top-0 hidden h-dvh shrink-0 flex-col py-6 md:flex md:w-[72px] xl:w-[232px]">
      <Link href="/" className="mb-8 flex justify-center px-2 xl:justify-start">
        <Logo className="xl:hidden" compact />
        <Logo className="hidden xl:inline-flex" />
      </Link>
      <nav className="flex flex-col gap-1">
        {NAV.map((item) => {
          const active = isActive(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              data-demo={item.demo}
              className={cn(
                "group relative flex items-center justify-center gap-3 rounded-2xl px-3 py-2.5 text-[15px] font-semibold transition-colors xl:justify-start",
                active ? "text-ink" : "text-ink-soft hover:bg-white/70 hover:text-ink",
              )}
            >
              {active && (
                <motion.span
                  layoutId="nav-pill"
                  className="absolute inset-0 rounded-2xl bg-white shadow-[var(--shadow-soft)]"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              )}
              <span className="relative">
                <Icon className={cn("size-[22px] transition-transform group-hover:scale-110", active && "text-pink")} strokeWidth={active ? 2.5 : 2.2} />
                {item.href === "/messages" && unreadDM > 0 && (
                  <span data-demo="dm-unread" className="absolute -top-2 -right-2.5 grid min-w-[18px] place-items-center rounded-full bg-pink px-1 text-[10px] font-bold leading-[18px] text-white ring-2 ring-canvas">
                    {unreadDM}
                  </span>
                )}
              </span>
              <span className="relative hidden xl:inline">{item.label}</span>
            </Link>
          );
        })}
        <NotificationBell />
        <Link
          href={`/u/${me.handle}`}
          data-demo="nav-profile"
          className={cn(
            "group relative flex items-center justify-center gap-3 rounded-2xl px-3 py-2.5 text-[15px] font-semibold transition-colors xl:justify-start",
            pathname.startsWith(`/u/${me.handle}`) ? "bg-white text-ink shadow-[var(--shadow-soft)]" : "text-ink-soft hover:bg-white/70 hover:text-ink",
          )}
        >
          <UserAvatar src={me.avatar} name={me.name} size={24} />
          <span className="hidden xl:inline">我的</span>
        </Link>
      </nav>
      <Link
        href="/create"
        data-demo="nav-create"
        className="group mt-6 flex items-center justify-center gap-2 rounded-2xl bg-candy py-3 font-display text-base font-bold text-white shadow-[var(--shadow-glow)] transition-transform hover:-translate-y-0.5 active:scale-95"
      >
        <Plus className="size-5 transition-transform group-hover:rotate-90" strokeWidth={3} />
        <span className="hidden xl:inline">AI 创作</span>
      </Link>
      <div className="mt-auto hidden items-center gap-3 rounded-2xl bg-white/60 p-2.5 xl:flex">
        <UserAvatar src={me.avatar} name={me.name} size={36} ring />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold">{me.name}</p>
          <p className="flex items-center gap-1 text-[11px] text-ink-faint">
            <span className={cn("size-1.5 rounded-full", connected ? "bg-mint" : "bg-ink-faint")} />
            {connected ? "实时在线" : "连接中…"}
          </p>
        </div>
        <form action={logout}>
          <button data-demo="logout" className="grid size-8 place-items-center rounded-full text-ink-faint hover:bg-muted hover:text-ink" title="切换账号">
            <LogOut className="size-4" />
          </button>
        </form>
      </div>
    </aside>
  );
}
