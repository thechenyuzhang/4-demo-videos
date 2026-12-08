"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, Users, MessageCircle, Plus, Search } from "lucide-react";
import { Logo } from "@/components/common/logo";
import { UserAvatar } from "@/components/common/user-avatar";
import { useRealtimeContext } from "@/components/realtime/realtime-provider";
import { NotificationBell } from "./notification-bell";
import { isActive } from "./side-nav";
import { cn } from "@/lib/utils";

export function MobileTopBar() {
  return (
    <header className="glass sticky top-0 z-40 flex items-center justify-between border-b border-white/60 px-4 py-2.5 md:hidden">
      <Link href="/">
        <Logo />
      </Link>
      <div className="flex items-center gap-2">
        <Link href="/search" className="grid size-10 place-items-center rounded-full bg-white shadow-[var(--shadow-sticker)]" aria-label="搜索">
          <Search className="size-5" />
        </Link>
        <NotificationBell variant="icon" />
      </div>
    </header>
  );
}

export function MobileTabBar() {
  const pathname = usePathname();
  const { me, unreadDM } = useRealtimeContext();
  const items = [
    { href: "/", label: "发现", icon: Compass },
    { href: "/circles", label: "圈子", icon: Users },
    { href: "/create", label: "", icon: Plus },
    { href: "/messages", label: "私信", icon: MessageCircle },
    { href: `/u/${me.handle}`, label: "我的", icon: null },
  ];
  return (
    <nav className="glass fixed inset-x-3 bottom-3 z-40 flex items-center justify-around rounded-[26px] border border-white/70 px-2 py-1.5 shadow-[var(--shadow-lift)] md:hidden">
      {items.map((it) => {
        const active = isActive(pathname, it.href);
        if (it.href === "/create")
          return (
            <Link key={it.href} href="/create" className="grid size-12 place-items-center rounded-2xl bg-candy text-white shadow-[var(--shadow-glow)]" aria-label="AI 创作">
              <Plus className="size-6" strokeWidth={3} />
            </Link>
          );
        const Icon = it.icon;
        return (
          <Link key={it.href} href={it.href} className={cn("relative flex w-14 flex-col items-center gap-0.5 py-1 text-[10px] font-semibold", active ? "text-pink" : "text-ink-soft")}>
            {Icon ? <Icon className="size-[22px]" strokeWidth={active ? 2.5 : 2} /> : <UserAvatar src={me.avatar} name={me.name} size={22} />}
            {it.label}
            {it.href === "/messages" && unreadDM > 0 && <span className="absolute top-0 right-2.5 size-2 rounded-full bg-pink" />}
          </Link>
        );
      })}
    </nav>
  );
}
