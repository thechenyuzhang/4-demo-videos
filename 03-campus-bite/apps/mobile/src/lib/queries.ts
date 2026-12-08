import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from './api';
import { useAuth } from './auth';
import type { Cart, CartLine, Category, Checkout, Coupon, Dish, Home, Order, Profile, Review, ReviewSummary, Selection, Shop, WalletTxn } from './types';

export const useHome = () => useQuery({ queryKey: ['home'], queryFn: () => api.get<Home>('/home') });

export const useShop = (id: number) =>
  useQuery({ queryKey: ['shop', id], queryFn: () => api.get<{ shop: Shop; favorite: boolean }>(`/shops/${id}`), enabled: id > 0 });

export const useMenu = (id: number) => useQuery({ queryKey: ['menu', id], queryFn: () => api.get<Category[]>(`/shops/${id}/menu`), enabled: id > 0 });

export const useShopReviews = (id: number, enabled: boolean) =>
  useQuery({ queryKey: ['reviews', id], queryFn: () => api.get<{ summary: ReviewSummary; reviews: Review[] }>(`/shops/${id}/reviews`), enabled: id > 0 && enabled });

export function useCart() {
  const { token } = useAuth();
  return useQuery({ queryKey: ['cart'], queryFn: () => api.get<Cart>('/cart'), enabled: !!token });
}

export function useAddToCart() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { dish_id: number; qty: number; options?: Selection }) => api.post<{ cart: Cart; line: CartLine }>('/cart/items', v),
    onSuccess: (res) => qc.setQueryData(['cart'], res.cart),
  });
}

export function useUpdateCartLine() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; qty: number }) => api.patch<Cart>(`/cart/items/${v.id}`, { qty: v.qty }),
    onSuccess: (cart) => qc.setQueryData(['cart'], cart),
  });
}

export function useClearCart() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (merchantId: number) => api.del<Cart>(`/cart?merchant_id=${merchantId}`),
    onSuccess: (cart) => qc.setQueryData(['cart'], cart),
  });
}

export function useProfile() {
  const { token } = useAuth();
  return useQuery({ queryKey: ['profile'], queryFn: () => api.get<Profile>('/me'), enabled: !!token });
}

export const useCoupons = () => useQuery({ queryKey: ['coupons'], queryFn: () => api.get<Coupon[]>('/me/coupons') });
export const useFavorites = () => useQuery({ queryKey: ['favorites'], queryFn: () => api.get<Shop[]>('/me/favorites') });
export const useWallet = () => useQuery({ queryKey: ['wallet'], queryFn: () => api.get<{ balance_cents: number; transactions: WalletTxn[] }>('/me/wallet') });

export const useOrders = (status: 'active' | 'history') =>
  useQuery({ queryKey: ['orders', status], queryFn: () => api.get<Order[]>(`/orders?status=${status}`) });

export const useOrder = (id: number) => useQuery({ queryKey: ['order', id], queryFn: () => api.get<Order>(`/orders/${id}`), enabled: id > 0 });

export const useCheckout = (merchantId: number) =>
  useQuery({ queryKey: ['checkout', merchantId], queryFn: () => api.get<Checkout>(`/checkout?merchant_id=${merchantId}`), enabled: merchantId > 0 });

export const useSearch = (q: string) =>
  useQuery({ queryKey: ['search', q], queryFn: () => api.get<{ shops: Shop[]; dishes: Dish[] }>(`/search?q=${encodeURIComponent(q)}`), enabled: q.trim().length > 0 });

export const useReviewTags = () => useQuery({ queryKey: ['review-tags'], queryFn: () => api.get<string[]>('/review-tags'), staleTime: Infinity });
