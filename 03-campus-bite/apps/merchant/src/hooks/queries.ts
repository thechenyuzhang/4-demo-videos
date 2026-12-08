import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'

export const useStore = () => useQuery({ queryKey: ['store'], queryFn: api.store, refetchInterval: 30000 })
export const useAnalytics = () => useQuery({ queryKey: ['analytics'], queryFn: api.analytics, refetchInterval: 30000 })
export const useActiveOrders = () => useQuery({ queryKey: ['orders', 'active'], queryFn: () => api.orders('active'), refetchInterval: 60000 })
export const useTodayOrders = () => useQuery({ queryKey: ['orders', 'today'], queryFn: () => api.orders('today'), refetchInterval: 60000 })
export const useMenu = () => useQuery({ queryKey: ['menu'], queryFn: api.menu })
