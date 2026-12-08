import { API_URL } from './config'
import type {
  Analytics,
  Category,
  Dish,
  DishInput,
  Merchant,
  OpsStatus,
  Order,
  Review,
  ReviewsResponse,
  User,
} from './types'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const TOKEN_KEY = 'campusbite.merchant.auth'

export interface Session {
  token: string
  user: User
}

export function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(TOKEN_KEY)
    return raw ? (JSON.parse(raw) as Session) : null
  } catch {
    return null
  }
}

export function saveSession(s: Session | null) {
  if (s) localStorage.setItem(TOKEN_KEY, JSON.stringify(s))
  else localStorage.removeItem(TOKEN_KEY)
}

let onUnauthorized: (() => void) | null = null
export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn
}

export async function request<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const headers = new Headers(init.headers)
  const session = loadSession()
  if (session) headers.set('Authorization', `Bearer ${session.token}`)
  let body = init.body
  if (init.json !== undefined) {
    headers.set('Content-Type', 'application/json')
    body = JSON.stringify(init.json)
  }
  let res: Response
  try {
    res = await fetch(API_URL + path, { ...init, headers, body })
  } catch {
    throw new ApiError(0, '无法连接到服务器，正在重试…')
  }
  if (res.status === 204) return undefined as T
  const text = await res.text()
  let data: unknown = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = text
  }
  if (!res.ok) {
    const err = data !== null && typeof data === 'object' && 'error' in data ? String((data as { error: unknown }).error) : ''
    const msg = err || `请求失败 (${res.status})`
    if (res.status === 401 && session) onUnauthorized?.()
    throw new ApiError(res.status, msg)
  }
  return data as T
}

export const api = {
  login: (username: string, password: string) =>
    request<{ token: string; user: User }>('/api/v1/auth/login', { method: 'POST', json: { username, password, role: 'merchant' } }),
  shops: () => request<Merchant[]>('/api/v1/shops'),
  store: () => request<Merchant>('/api/v1/merchant/store'),
  updateStore: (patch: Partial<Pick<Merchant, 'is_open' | 'prep_capacity' | 'avg_prep_minutes' | 'notice'>>) =>
    request<Merchant>('/api/v1/merchant/store', { method: 'PATCH', json: patch }),
  orders: (scope: 'active' | 'today') =>
    request<Order[]>(`/api/v1/merchant/orders${scope === 'active' ? '?scope=active' : ''}`),
  transition: (id: number, action: 'accept' | 'start' | 'ready' | 'complete' | 'reject', reason?: string) =>
    request<Order>(`/api/v1/merchant/orders/${id}/${action}`, { method: 'POST', json: reason ? { reason } : {} }),
  menu: () => request<Category[]>('/api/v1/merchant/menu'),
  createDish: (input: DishInput) => request<Dish>('/api/v1/merchant/dishes', { method: 'POST', json: input }),
  updateDish: (id: number, input: DishInput) => request<Dish>(`/api/v1/merchant/dishes/${id}`, { method: 'PATCH', json: input }),
  deleteDish: (id: number) => request<void>(`/api/v1/merchant/dishes/${id}`, { method: 'DELETE' }),
  createCategory: (name: string, icon: string) =>
    request<Category>('/api/v1/merchant/categories', { method: 'POST', json: { name, icon } }),
  updateCategory: (id: number, name: string, icon: string) =>
    request<void>(`/api/v1/merchant/categories/${id}`, { method: 'PATCH', json: { name, icon } }),
  deleteCategory: (id: number) => request<void>(`/api/v1/merchant/categories/${id}`, { method: 'DELETE' }),
  images: () => request<string[]>('/api/v1/merchant/images'),
  analytics: () => request<Analytics>('/api/v1/merchant/analytics'),
  reviews: (filter: 'all' | 'unreplied') => request<ReviewsResponse>(`/api/v1/merchant/reviews?filter=${filter}`),
  reply: (id: number, reply: string) => request<Review>(`/api/v1/merchant/reviews/${id}/reply`, { method: 'POST', json: { reply } }),
  ops: () => request<OpsStatus>('/api/v1/ops/status'),
}

/** Fetch a raw text endpoint (e.g. /metrics) and measure its latency. */
export async function probe(path: string): Promise<{ ok: boolean; status: number; ms: number; text: string }> {
  const t0 = performance.now()
  try {
    const res = await fetch(API_URL + path, { cache: 'no-store' })
    const text = await res.text()
    return { ok: res.ok, status: res.status, ms: performance.now() - t0, text }
  } catch {
    return { ok: false, status: 0, ms: performance.now() - t0, text: '' }
  }
}
