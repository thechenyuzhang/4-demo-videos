// Package store is the PostgreSQL data-access layer (pgx v5, hand-written SQL).
package store

import (
	"errors"
	"time"

	"campusbite/api/internal/domain"
)

// ErrNotFound is returned when a row does not exist (or is not visible to the caller).
var ErrNotFound = errors.New("not found")

// ErrInsufficientBalance is returned when the campus card cannot cover a payment.
var ErrInsufficientBalance = errors.New("insufficient campus card balance")

// User is a student, merchant operator or admin account.
type User struct {
	ID           int64     `json:"id"`
	Role         string    `json:"role"`
	Username     string    `json:"username"`
	Name         string    `json:"name"`
	Avatar       string    `json:"avatar"`
	College      string    `json:"college"`
	BalanceCents int       `json:"balance_cents"`
	MerchantID   *int64    `json:"merchant_id,omitempty"`
	CreatedAt    time.Time `json:"created_at"`
	PasswordHash string    `json:"-"`
}

// Merchant is a canteen window or campus shop.
type Merchant struct {
	ID             int64    `json:"id"`
	Slug           string   `json:"slug"`
	Name           string   `json:"name"`
	Category       string   `json:"category"`
	Letter         string   `json:"letter"`
	Location       string   `json:"location"`
	Description    string   `json:"description"`
	Notice         string   `json:"notice"`
	Banner         string   `json:"banner"`
	Logo           string   `json:"logo"`
	Tags           []string `json:"tags"`
	DistanceM      int      `json:"distance_m"`
	OpenTime       string   `json:"open_time"`
	CloseTime      string   `json:"close_time"`
	IsOpen         bool     `json:"is_open"`
	PrepCapacity   int      `json:"prep_capacity"`
	AvgPrepMinutes int      `json:"avg_prep_minutes"`
	MinOrderCents  int      `json:"min_order_cents"`
	Rating         float64  `json:"rating"`
	RatingCount    int      `json:"rating_count"`
	MonthlySales   int      `json:"monthly_sales"`
	Sort           int      `json:"sort"`

	// Live fields, filled from the kitchen queue.
	QueueLength int    `json:"queue_length"`
	WaitMinutes int    `json:"wait_minutes"`
	WaitLevel   string `json:"wait_level"`
}

// Kitchen returns the merchant's kitchen model for ETA estimation.
func (m Merchant) Kitchen() domain.Kitchen {
	return domain.Kitchen{Capacity: m.PrepCapacity, AvgPrepMinutes: m.AvgPrepMinutes}
}

// ApplyQueue fills the live wait fields from a kitchen queue length.
func (m *Merchant) ApplyQueue(queue int) {
	m.QueueLength = queue
	m.WaitMinutes = m.Kitchen().WaitMinutes(queue)
	m.WaitLevel = domain.WaitLevel(m.WaitMinutes)
	if !m.IsOpen {
		m.WaitLevel = "closed"
	}
}

// Category is a menu section of a merchant.
type Category struct {
	ID         int64  `json:"id"`
	MerchantID int64  `json:"merchant_id"`
	Name       string `json:"name"`
	Icon       string `json:"icon"`
	Sort       int    `json:"sort"`
	Dishes     []Dish `json:"dishes"`
}

// Dish is a menu item.
type Dish struct {
	ID                 int64                `json:"id"`
	MerchantID         int64                `json:"merchant_id"`
	CategoryID         *int64               `json:"category_id"`
	Slug               string               `json:"slug"`
	Name               string               `json:"name"`
	Description        string               `json:"description"`
	PriceCents         int                  `json:"price_cents"`
	OriginalPriceCents *int                 `json:"original_price_cents"`
	Image              string               `json:"image"`
	Tags               []string             `json:"tags"`
	Spicy              int                  `json:"spicy"`
	Calories           int                  `json:"calories"`
	Options            []domain.OptionGroup `json:"options"`
	IsSoldOut          bool                 `json:"is_sold_out"`
	MonthlySales       int                  `json:"monthly_sales"`
	Sort               int                  `json:"sort"`
	UpdatedAt          time.Time            `json:"updated_at"`

	// Joined fields used by search / AI.
	MerchantName string `json:"merchant_name,omitempty"`
	CategoryName string `json:"category_name,omitempty"`
}

// Banner is a home-screen promotion.
type Banner struct {
	ID         int64  `json:"id"`
	Title      string `json:"title"`
	Subtitle   string `json:"subtitle"`
	Image      string `json:"image"`
	MerchantID *int64 `json:"merchant_id"`
	Action     string `json:"action"`
	Sort       int    `json:"sort"`
}

// UserCoupon is a coupon held by a student.
type UserCoupon struct {
	ID            int64      `json:"id"`
	CouponID      int64      `json:"coupon_id"`
	Title         string     `json:"title"`
	Description   string     `json:"description"`
	DiscountCents int        `json:"discount_cents"`
	MinSpendCents int        `json:"min_spend_cents"`
	MerchantID    *int64     `json:"merchant_id"`
	MerchantName  string     `json:"merchant_name,omitempty"`
	ValidUntil    time.Time  `json:"valid_until"`
	UsedAt        *time.Time `json:"used_at"`
}

// Domain converts the row to the pricing model.
func (c UserCoupon) Domain() domain.Coupon {
	return domain.Coupon{
		UserCouponID: c.ID, Title: c.Title, DiscountCents: c.DiscountCents,
		MinSpendCents: c.MinSpendCents, MerchantID: c.MerchantID, ValidUntil: c.ValidUntil, Used: c.UsedAt != nil,
	}
}

// OrderItem is a line of an order (a snapshot of the dish at order time).
type OrderItem struct {
	ID             int64            `json:"id"`
	DishID         *int64           `json:"dish_id"`
	Name           string           `json:"name"`
	Image          string           `json:"image"`
	UnitPriceCents int              `json:"unit_price_cents"`
	Qty            int              `json:"qty"`
	Options        domain.Selection `json:"options"`
	OptionsText    string           `json:"options_text"`
}

// OrderEvent is one step of the order timeline.
type OrderEvent struct {
	Status    string    `json:"status"`
	Label     string    `json:"label"`
	Note      string    `json:"note"`
	CreatedAt time.Time `json:"created_at"`
}

// Order is a pickup order with its items and timeline.
type Order struct {
	ID               int64      `json:"id"`
	OrderNo          string     `json:"order_no"`
	UserID           int64      `json:"user_id"`
	MerchantID       int64      `json:"merchant_id"`
	Status           string     `json:"status"`
	StatusLabel      string     `json:"status_label"`
	SubtotalCents    int        `json:"subtotal_cents"`
	DiscountCents    int        `json:"discount_cents"`
	TotalCents       int        `json:"total_cents"`
	PaymentMethod    string     `json:"payment_method"`
	PaidAt           *time.Time `json:"paid_at"`
	PickupCode       string     `json:"pickup_code"`
	PickupAt         *time.Time `json:"pickup_at"`
	Note             string     `json:"note"`
	ItemCount        int        `json:"item_count"`
	EstimatedReadyAt *time.Time `json:"estimated_ready_at"`
	AcceptedAt       *time.Time `json:"accepted_at"`
	PreparingAt      *time.Time `json:"preparing_at"`
	ReadyAt          *time.Time `json:"ready_at"`
	CompletedAt      *time.Time `json:"completed_at"`
	RejectedAt       *time.Time `json:"rejected_at"`
	CancelledAt      *time.Time `json:"cancelled_at"`
	RejectReason     string     `json:"reject_reason"`
	RefundedCents    int        `json:"refunded_cents"`
	CreatedAt        time.Time  `json:"created_at"`
	UpdatedAt        time.Time  `json:"updated_at"`

	MerchantName     string `json:"merchant_name"`
	MerchantLogo     string `json:"merchant_logo"`
	MerchantLocation string `json:"merchant_location"`
	MerchantBanner   string `json:"merchant_banner"`
	UserName         string `json:"user_name"`
	UserCollege      string `json:"user_college"`

	Items  []OrderItem  `json:"items"`
	Events []OrderEvent `json:"events"`
	Review *Review      `json:"review"`

	QueuePosition int `json:"queue_position"`
	QueueTotal    int `json:"queue_total"`
}

// Review is a student's rating of a completed order.
type Review struct {
	ID         int64      `json:"id"`
	OrderID    int64      `json:"order_id"`
	UserID     int64      `json:"user_id"`
	MerchantID int64      `json:"merchant_id"`
	Rating     int        `json:"rating"`
	Tags       []string   `json:"tags"`
	Content    string     `json:"content"`
	Reply      string     `json:"reply"`
	RepliedAt  *time.Time `json:"replied_at"`
	CreatedAt  time.Time  `json:"created_at"`
	UserName   string     `json:"user_name,omitempty"`
	UserAvatar string     `json:"user_avatar,omitempty"`
	Items      string     `json:"items,omitempty"`
}

// WalletTxn is a campus-card ledger entry.
type WalletTxn struct {
	ID          int64     `json:"id"`
	AmountCents int       `json:"amount_cents"`
	Kind        string    `json:"kind"`
	OrderID     *int64    `json:"order_id"`
	Title       string    `json:"title"`
	CreatedAt   time.Time `json:"created_at"`
}
