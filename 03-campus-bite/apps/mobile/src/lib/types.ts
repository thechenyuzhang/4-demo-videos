export type WaitLevel = 'fast' | 'normal' | 'busy' | 'closed';

export interface Shop {
  id: number;
  slug: string;
  name: string;
  category: string;
  letter: string;
  location: string;
  description: string;
  notice: string;
  banner: string;
  logo: string;
  tags: string[];
  distance_m: number;
  open_time: string;
  close_time: string;
  is_open: boolean;
  prep_capacity: number;
  avg_prep_minutes: number;
  rating: number;
  rating_count: number;
  monthly_sales: number;
  queue_length: number;
  wait_minutes: number;
  wait_level: WaitLevel;
}

export interface OptionChoice { name: string; price_cents: number }
export interface OptionGroup { name: string; type: 'single' | 'multi'; required: boolean; max?: number; default?: string; choices: OptionChoice[] }
export type Selection = Record<string, string[]>;

export interface Dish {
  id: number;
  merchant_id: number;
  category_id: number | null;
  name: string;
  description: string;
  price_cents: number;
  original_price_cents: number | null;
  image: string;
  tags: string[];
  spicy: number;
  calories: number;
  options: OptionGroup[];
  is_sold_out: boolean;
  monthly_sales: number;
  merchant_name?: string;
}

export interface Category { id: number; merchant_id: number; name: string; icon: string; dishes: Dish[] }

export interface Banner { id: number; title: string; subtitle: string; image: string; merchant_id: number | null; action: string }
export interface CategoryChip { key: string; name: string; emoji: string; color: string }
export interface Home { banners: Banner[]; categories: CategoryChip[]; shops: Shop[] }

export interface User { id: number; role: string; username: string; name: string; avatar: string; college: string; balance_cents: number }

export interface CartLine {
  id: string; dish_id: number; merchant_id: number; name: string; image: string; unit_price_cents: number; qty: number;
  options: Selection; options_text: string; line_total_cents: number; sold_out: boolean; unavailable: boolean;
}
export interface CartGroup {
  merchant_id: number; merchant_name: string; merchant_logo: string; location: string; is_open: boolean; wait_minutes: number;
  lines: CartLine[]; count: number; subtotal_cents: number;
}
export interface Cart { groups: CartGroup[]; count: number; total_cents: number }

export interface Coupon {
  id: number; title: string; description: string; discount_cents: number; min_spend_cents: number; merchant_id: number | null;
  merchant_name?: string; valid_until: string; used_at: string | null; applicable?: boolean; reason?: string;
}

export interface PickupSlot { value: string; label: string; hint: string }
export interface Checkout {
  merchant: Shop; group: CartGroup; coupons: Coupon[]; best_coupon_id: number | null; slots: PickupSlot[];
  balance_cents: number; estimated_wait_minutes: number; payment_methods: { key: string; name: string; hint: string }[];
}

export type OrderStatus = 'placed' | 'accepted' | 'preparing' | 'ready' | 'completed' | 'rejected' | 'cancelled';

export interface OrderItem { id: number; dish_id: number | null; name: string; image: string; unit_price_cents: number; qty: number; options: Selection; options_text: string }
export interface OrderEvent { status: OrderStatus; label: string; note: string; created_at: string }
export interface Review {
  id: number; order_id: number; rating: number; tags: string[]; content: string; reply: string; replied_at: string | null; created_at: string;
  user_name?: string; user_avatar?: string; items?: string;
}
export interface Order {
  id: number; order_no: string; user_id: number; merchant_id: number; status: OrderStatus; status_label: string;
  subtotal_cents: number; discount_cents: number; total_cents: number; payment_method: 'campus_card' | 'qr';
  paid_at: string | null; pickup_code: string; pickup_at: string | null; note: string; item_count: number;
  estimated_ready_at: string | null; accepted_at: string | null; preparing_at: string | null; ready_at: string | null;
  completed_at: string | null; rejected_at: string | null; cancelled_at: string | null; reject_reason: string; refunded_cents: number;
  created_at: string; merchant_name: string; merchant_logo: string; merchant_location: string; merchant_banner: string;
  items: OrderItem[]; events: OrderEvent[]; review: Review | null; queue_position: number; queue_total: number;
}

export interface WalletTxn { id: number; amount_cents: number; kind: 'pay' | 'refund' | 'topup'; order_id: number | null; title: string; created_at: string }
export interface Profile { user: User; stats: { orders: number; coupons: number; favorites: number } }

export interface ReviewSummary { average: number; count: number; distribution: Record<string, number>; top_tags: { tag: string; count: number }[]; unreplied: number }

export interface DishCard {
  id: number; merchant_id: number; merchant_name: string; name: string; description: string; price_cents: number; image: string;
  tags: string[]; spicy: number; sold_out: boolean; wait_minutes: number; reason?: string; has_options: boolean;
}
