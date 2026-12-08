import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';

import { api, errorMessage } from './api';
import { useToast } from './toast';
import type { Cart, Order } from './types';

/** 再来一单: copies an old order back into the cart and opens checkout. */
export function useReorder() {
  const qc = useQueryClient();
  const toast = useToast();
  return async (o: Pick<Order, 'id' | 'merchant_id'>) => {
    try {
      const res = await api.post<{ cart: Cart; skipped: string[] }>(`/orders/${o.id}/reorder`);
      qc.setQueryData(['cart'], res.cart);
      if (res.skipped.length) toast({ title: '部分菜品已售罄', message: res.skipped.join('、'), tone: 'warn' });
      else toast({ title: '已帮你加回购物车', emoji: '🔁', tone: 'success', duration: 1500 });
      router.push(`/checkout/${o.merchant_id}`);
    } catch (e) {
      toast({ title: '再来一单失败', message: errorMessage(e), tone: 'error' });
    }
  };
}
