"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import type { RealtimeEvent } from "@/lib/realtime";
import type { NotificationData, UserLite } from "@/lib/types";
import { markNotificationsRead } from "@/app/actions";
import { UserAvatar } from "@/components/common/user-avatar";

type Listener = (e: RealtimeEvent) => void;

interface RealtimeCtx {
  me: UserLite & { interests: string[] };
  connected: boolean;
  notifications: NotificationData[];
  unreadNotifications: number;
  unreadDM: number;
  setUnreadDM: (fn: (n: number) => number) => void;
  markAllRead: () => void;
  subscribe: (fn: Listener) => () => void;
  /** Conversation currently on screen — DM toasts are suppressed for it. */
  activeConversationRef: React.RefObject<string | null>;
}

const Ctx = createContext<RealtimeCtx | null>(null);

export function useRealtimeContext() {
  const v = useContext(Ctx);
  if (!v) throw new Error("RealtimeProvider missing");
  return v;
}

/** Subscribe to live events (SSE) for the lifetime of the component. */
export function useRealtime(fn: Listener) {
  const { subscribe } = useRealtimeContext();
  const ref = useRef(fn);
  useEffect(() => {
    ref.current = fn;
  });
  useEffect(() => subscribe((e) => ref.current(e)), [subscribe]);
}

export function RealtimeProvider({
  me,
  initialNotifications,
  initialUnread,
  initialUnreadDM,
  children,
}: {
  me: UserLite & { interests: string[] };
  initialNotifications: NotificationData[];
  initialUnread: number;
  initialUnreadDM: number;
  children: React.ReactNode;
}) {
  const [connected, setConnected] = useState(false);
  const [notifications, setNotifications] = useState(initialNotifications);
  const [unreadNotifications, setUnread] = useState(initialUnread);
  const [unreadDM, setUnreadDMState] = useState(initialUnreadDM);
  const listeners = useRef(new Set<Listener>());
  const activeConversationRef = useRef<string | null>(null);
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  const router = useRouter();

  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    const es = new EventSource("/api/stream");
    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);
    es.onmessage = (msg) => {
      const raw = JSON.parse(msg.data) as RealtimeEvent | { type: "ready" | "ping" };
      if (raw.type === "ready") return setConnected(true);
      if (raw.type === "ping") return;
      const e = raw as RealtimeEvent;
      if (e.type === "notification") {
        const n: NotificationData = { ...e.notification, read: false };
        setNotifications((list) => [n, ...list.filter((x) => x.id !== n.id)].slice(0, 40));
        setUnread(e.unread);
        toast(n.text, {
          icon: n.actor ? <UserAvatar src={n.actor.avatar} name={n.actor.name} size={28} /> : "🔔",
          action: n.href ? { label: "查看", onClick: () => router.push(n.href!) } : undefined,
          duration: 4500,
        });
      }
      if (e.type === "dm" && e.message.senderId !== me.id) {
        if (activeConversationRef.current !== e.conversationId) {
          setUnreadDMState((n) => n + 1);
          toast("💌 收到一条新私信", {
            description: e.message.body.slice(0, 40),
            action: { label: "回复", onClick: () => router.push(`/messages/${e.conversationId}`) },
          });
        }
      }
      listeners.current.forEach((fn) => fn(e));
    };
    return () => es.close();
  }, [me.id, router]);

  const subscribe = useCallback((fn: Listener) => {
    listeners.current.add(fn);
    return () => void listeners.current.delete(fn);
  }, []);

  const markAllRead = useCallback(() => {
    setUnread(0);
    setNotifications((l) => l.map((n) => ({ ...n, read: true })));
    void markNotificationsRead();
  }, []);

  const setUnreadDM = useCallback((fn: (n: number) => number) => setUnreadDMState((n) => Math.max(0, fn(n))), []);

  const value = useMemo(
    () => ({ me, connected, notifications, unreadNotifications, unreadDM, setUnreadDM, markAllRead, subscribe, activeConversationRef }),
    [me, connected, notifications, unreadNotifications, unreadDM, setUnreadDM, markAllRead, subscribe],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
