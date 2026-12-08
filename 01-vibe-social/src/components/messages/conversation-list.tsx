"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import type { ConversationSummary } from "@/lib/types";
import { UserAvatar } from "@/components/common/user-avatar";
import { useRealtime, useRealtimeContext } from "@/components/realtime/realtime-provider";
import { cn, timeAgo } from "@/lib/utils";

export function ConversationList({ initial }: { initial: ConversationSummary[] }) {
  const [convs, setConvs] = useState(initial);
  const [prevInitial, setPrevInitial] = useState(initial);
  if (prevInitial !== initial) {
    setPrevInitial(initial);
    setConvs(initial);
  }
  const router = useRouter();
  const pathname = usePathname();
  const { me } = useRealtimeContext();
  const activeId = pathname.split("/")[2];

  useRealtime((e) => {
    if (e.type !== "dm") return;
    if (!convs.some((c) => c.id === e.conversationId)) return router.refresh();
    setConvs((list) => {
      const c = list.find((x) => x.id === e.conversationId);
      if (!c) return list; // brand-new conversation: picked up on next navigation
      const incoming = e.message.senderId !== me.id && e.conversationId !== activeId;
      const updated = { ...c, lastMessage: { body: e.message.body, senderId: e.message.senderId, createdAt: e.message.createdAt }, updatedAt: e.message.createdAt, unread: incoming ? c.unread + 1 : c.unread };
      return [updated, ...list.filter((x) => x.id !== c.id)];
    });
  });

  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pt-5 pb-3">
        <h1 className="font-display text-2xl font-black">私信</h1>
        <p className="text-xs text-ink-faint">实时送达 · AI 帮你接话</p>
      </div>
      <ul className="flex-1 space-y-1 overflow-y-auto px-2 pb-3">
        <AnimatePresence initial={false}>
          {convs.map((c) => {
            const active = c.id === activeId;
            const unread = active ? 0 : c.unread;
            return (
              <motion.li key={c.id} layout transition={{ type: "spring", stiffness: 400, damping: 34 }}>
                <Link
                  href={`/messages/${c.id}`}
                  data-demo={`conversation-${c.other.handle}`}
                  className={cn("flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors", active ? "bg-candy-soft" : "hover:bg-muted/70")}
                >
                  <UserAvatar src={c.other.avatar} name={c.other.name} size={46} ring={active} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-bold">{c.other.name}</p>
                      {c.lastMessage && <span className="shrink-0 text-[10px] text-ink-faint">{timeAgo(c.lastMessage.createdAt)}</span>}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <p className={cn("truncate text-xs", unread ? "font-semibold text-ink" : "text-ink-faint")}>
                        {c.lastMessage ? `${c.lastMessage.senderId === me.id ? "我：" : ""}${c.lastMessage.body}` : "打个招呼吧 👋"}
                      </p>
                      {unread > 0 && <span className="grid min-w-[18px] place-items-center rounded-full bg-pink px-1 text-[10px] font-bold leading-[18px] text-white">{unread}</span>}
                    </div>
                  </div>
                </Link>
              </motion.li>
            );
          })}
        </AnimatePresence>
        {convs.length === 0 && <li className="px-4 py-10 text-center text-sm text-ink-faint">还没有私信，去「找搭子」认识新朋友吧</li>}
      </ul>
    </div>
  );
}
