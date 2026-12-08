import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

import { useAuth } from './auth';
import { WS_URL } from './config';
import { useToast, type ToastInput } from './toast';
import type { Home, Order, Shop } from './types';

export interface RTEvent<T = unknown> { type: string; topic: string; data: T; ts: number }
type Handler = (ev: RTEvent<any>) => void;

const listeners = new Set<Handler>();
/** Dish ids whose price / stock just changed (for a flash highlight). */
export const changedDishes = new Map<number, number>();

const RealtimeContext = createContext<{ connected: boolean }>({ connected: false });

/** Subscribe to realtime events while the component is mounted. */
export function useRealtime(handler: Handler) {
  const ref = useRef(handler);
  useEffect(() => {
    ref.current = handler;
  });
  useEffect(() => {
    const h: Handler = (ev) => ref.current(ev);
    listeners.add(h);
    return () => {
      listeners.delete(h);
    };
  }, []);
}

export function useConnection() {
  return useContext(RealtimeContext);
}

const statusToast: Record<string, Omit<ToastInput, 'title'> & { verb: string }> = {
  accepted: { verb: '已接单', emoji: '👨‍🍳', tone: 'info', message: '商家正在准备你的餐品' },
  preparing: { verb: '开始制作啦', emoji: '🍳', tone: 'info', message: '后厨火力全开中…' },
  ready: { verb: '出餐啦！', emoji: '🛎️', tone: 'success', message: '请凭取餐码到窗口取餐' },
  completed: { verb: '已完成', emoji: '🎉', tone: 'success', message: '祝你用餐愉快，记得来评价哦' },
  rejected: { verb: '已拒单', emoji: '😢', tone: 'warn', message: '款项已原路退回' },
};

function applyEvent(qc: QueryClient, ev: RTEvent<any>, toast: (t: ToastInput) => void) {
  switch (ev.type) {
    case 'shop.updated': {
      const shop = ev.data as Shop;
      qc.setQueryData<Home>(['home'], (h) => (h ? { ...h, shops: h.shops.map((s) => (s.id === shop.id ? { ...s, ...shop } : s)) } : h));
      qc.setQueryData<{ shop: Shop; favorite: boolean }>(['shop', shop.id], (o) => (o ? { ...o, shop: { ...o.shop, ...shop } } : o));
      break;
    }
    case 'menu.updated': {
      const d = ev.data as { merchant_id: number; dish?: { id: number }; deleted_id?: number };
      if (d.dish) changedDishes.set(d.dish.id, Date.now());
      qc.invalidateQueries({ queryKey: ['menu', d.merchant_id] });
      qc.invalidateQueries({ queryKey: ['cart'] });
      qc.invalidateQueries({ queryKey: ['search'] });
      break;
    }
    case 'order.updated':
    case 'order.created': {
      const o = ev.data as Order;
      const prev = qc.getQueryData<Order>(['order', o.id]);
      qc.setQueryData(['order', o.id], o);
      qc.invalidateQueries({ queryKey: ['orders'] });
      const t = statusToast[o.status];
      if (ev.type === 'order.updated' && t && prev?.status !== o.status) {
        toast({ title: `${o.merchant_name} ${t.verb}`, message: o.status === 'ready' ? `取餐码 ${o.pickup_code} · ${o.merchant_location}` : t.message, emoji: t.emoji, tone: t.tone, onPress: () => router.push(`/order/${o.id}`) });
      }
      break;
    }
    case 'queue.updated': {
      const q = ev.data as { order_id: number; queue_position: number; queue_total: number; estimated_ready_at: string };
      qc.setQueryData<Order>(['order', q.order_id], (o) => (o ? { ...o, queue_position: q.queue_position, queue_total: q.queue_total, estimated_ready_at: q.estimated_ready_at } : o));
      break;
    }
    case 'cart.updated':
      qc.invalidateQueries({ queryKey: ['cart'] });
      break;
    case 'wallet.updated':
      qc.invalidateQueries({ queryKey: ['profile'] });
      qc.invalidateQueries({ queryKey: ['wallet'] });
      break;
    case 'review.replied': {
      const r = ev.data as { order_id: number; reply: string };
      toast({ title: '商家回复了你的评价', message: r.reply, emoji: '💬', tone: 'info', onPress: () => router.push(`/order/${r.order_id}`) });
      qc.invalidateQueries({ queryKey: ['order', r.order_id] });
      qc.invalidateQueries({ queryKey: ['orders'] });
      qc.invalidateQueries({ queryKey: ['reviews'] });
      break;
    }
    case 'demo.reset':
      qc.invalidateQueries();
      break;
  }
}

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { token } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let closed = false;
    let retry = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let everConnected = false;

    const connect = () => {
      ws = new WebSocket(token ? `${WS_URL}?token=${encodeURIComponent(token)}` : WS_URL);
      ws.onopen = () => {
        retry = 0;
        setConnected(true);
        if (everConnected) qc.invalidateQueries(); // re-sync after a reconnect
        everConnected = true;
      };
      ws.onmessage = (e) => {
        try {
          const ev = JSON.parse(String(e.data)) as RTEvent;
          applyEvent(qc, ev, toast);
          listeners.forEach((l) => l(ev));
        } catch {
          // ignore malformed frames
        }
      };
      ws.onclose = () => {
        setConnected(false);
        if (closed) return;
        retry = Math.min(retry + 1, 6);
        timer = setTimeout(connect, 400 * retry);
      };
      ws.onerror = () => ws?.close();
    };
    connect();
    return () => {
      closed = true;
      if (timer) clearTimeout(timer);
      ws?.close();
    };
  }, [token, qc, toast]);

  return <RealtimeContext.Provider value={{ connected }}>{children}</RealtimeContext.Provider>;
}
