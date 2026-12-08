// Mirrors of the Go API JSON models (services/api/internal/store, service).

export type OrderStatus = 'placed' | 'accepted' | 'preparing' | 'ready' | 'completed' | 'rejected' | 'cancelled'

export interface User {
  id: number
  role: 'student' | 'merchant' | 'admin'
  username: string
  name: string
  avatar: string
  college: string
  balance_cents: number
  merchant_id?: number
}

export interface Merchant {
  id: number
  slug: string
  name: string
  category: string
  letter: string
  location: string
  description: string
  notice: string
  banner: string
  logo: string
  tags: string[]
  distance_m: number
  open_time: string
  close_time: string
  is_open: boolean
  prep_capacity: number
  avg_prep_minutes: number
  min_order_cents: number
  rating: number
  rating_count: number
  monthly_sales: number
  sort: number
  queue_length: number
  wait_minutes: number
  wait_level: 'fast' | 'normal' | 'busy' | 'closed'
}

export interface OptionChoice {
  name: string
  price_cents: number
}

export interface OptionGroup {
  name: string
  type: 'single' | 'multi'
  required: boolean
  max?: number
  default?: string
  choices: OptionChoice[]
}

export interface Dish {
  id: number
  merchant_id: number
  category_id: number | null
  slug: string
  name: string
  description: string
  price_cents: number
  original_price_cents: number | null
  image: string
  tags: string[]
  spicy: number
  calories: number
  options: OptionGroup[]
  is_sold_out: boolean
  monthly_sales: number
  sort: number
  updated_at: string
  merchant_name?: string
  category_name?: string
}

export interface Category {
  id: number
  merchant_id: number
  name: string
  icon: string
  sort: number
  dishes: Dish[]
}

export interface OrderItem {
  id: number
  dish_id: number | null
  name: string
  image: string
  unit_price_cents: number
  qty: number
  options: Record<string, string[]> | null
  options_text: string
}

export interface OrderEvent {
  status: OrderStatus
  label: string
  note: string
  created_at: string
}

export interface Review {
  id: number
  order_id: number
  user_id: number
  merchant_id: number
  rating: number
  tags: string[]
  content: string
  reply: string
  replied_at: string | null
  created_at: string
  user_name?: string
  user_avatar?: string
  items?: string
}

export interface Order {
  id: number
  order_no: string
  user_id: number
  merchant_id: number
  status: OrderStatus
  status_label: string
  subtotal_cents: number
  discount_cents: number
  total_cents: number
  payment_method: 'campus_card' | 'qr'
  paid_at: string | null
  pickup_code: string
  pickup_at: string | null
  note: string
  item_count: number
  estimated_ready_at: string | null
  accepted_at: string | null
  preparing_at: string | null
  ready_at: string | null
  completed_at: string | null
  rejected_at: string | null
  cancelled_at: string | null
  reject_reason: string
  refunded_cents: number
  created_at: string
  updated_at: string
  merchant_name: string
  user_name: string
  user_college: string
  items: OrderItem[]
  events: OrderEvent[]
  review: Review | null
  queue_position: number
  queue_total: number
}

export interface KPIs {
  revenue_cents: number
  orders: number
  avg_ticket_cents: number
  avg_prep_minutes: number
  rejected: number
  customers: number
}

export interface ReviewSummary {
  average: number
  count: number
  distribution: Record<string, number>
  top_tags: { tag: string; count: number }[]
  unreplied: number
}

export interface Analytics {
  generated_at: string
  today: KPIs
  yesterday: KPIs
  hourly: { hour: number; orders: number; revenue_cents: number; yesterday_orders: number; yesterday_revenue_cents: number }[]
  daily: { date: string; orders: number; revenue_cents: number }[]
  top_items: { name: string; image: string; qty: number; revenue_cents: number }[]
  statuses: Record<string, number>
  payments: Record<string, number>
  reviews: ReviewSummary
}

export interface ReviewsResponse {
  summary: ReviewSummary
  reviews: Review[]
}

export interface Dependency {
  name: string
  kind: string
  status: 'up' | 'down'
  latency_ms: number
  version: string
  error: string
  details: Record<string, string | number>
}

export interface OpsStatus {
  service: string
  version: string
  commit: string
  go_version: string
  hostname: string
  pid: number
  started_at: string
  uptime_seconds: number
  goroutines: number
  heap_alloc_bytes: number
  sys_bytes: number
  gc_cycles: number
  ws_clients: number
  draining: boolean
  dependencies: Dependency[]
}

export interface RealtimeEvent<T = unknown> {
  type: string
  topic: string
  data: T
  ts: number
}

export interface DishInput {
  category_id?: number | null
  name?: string
  description?: string
  price_cents?: number
  original_price_cents?: number | null
  image?: string
  tags?: string[]
  spicy?: number
  calories?: number
  options?: OptionGroup[]
  is_sold_out?: boolean
  sort?: number
}
