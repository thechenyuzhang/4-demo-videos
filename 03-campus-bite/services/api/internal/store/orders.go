package store

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"math/big"
	"time"

	"github.com/jackc/pgx/v5"

	"campusbite/api/internal/domain"
)

const orderCols = `o.id, o.order_no, o.user_id, o.merchant_id, o.status, o.subtotal_cents, o.discount_cents, o.total_cents,
	o.payment_method, o.paid_at, o.pickup_code, o.pickup_at, o.note, o.item_count, o.estimated_ready_at,
	o.accepted_at, o.preparing_at, o.ready_at, o.completed_at, o.rejected_at, o.cancelled_at, o.reject_reason, o.refunded_cents,
	o.created_at, o.updated_at, m.name, m.logo, m.location, m.banner, u.name, u.college`

const orderFrom = ` FROM orders o JOIN merchants m ON m.id = o.merchant_id JOIN users u ON u.id = o.user_id `

func scanOrder(row pgx.Row) (Order, error) {
	var o Order
	err := row.Scan(&o.ID, &o.OrderNo, &o.UserID, &o.MerchantID, &o.Status, &o.SubtotalCents, &o.DiscountCents, &o.TotalCents,
		&o.PaymentMethod, &o.PaidAt, &o.PickupCode, &o.PickupAt, &o.Note, &o.ItemCount, &o.EstimatedReadyAt,
		&o.AcceptedAt, &o.PreparingAt, &o.ReadyAt, &o.CompletedAt, &o.RejectedAt, &o.CancelledAt, &o.RejectReason, &o.RefundedCents,
		&o.CreatedAt, &o.UpdatedAt, &o.MerchantName, &o.MerchantLogo, &o.MerchantLocation, &o.MerchantBanner, &o.UserName, &o.UserCollege)
	if errors.Is(err, pgx.ErrNoRows) {
		return o, ErrNotFound
	}
	o.StatusLabel = domain.OrderStatus(o.Status).Label()
	o.Items = []OrderItem{}
	o.Events = []OrderEvent{}
	return o, err
}

// OrderFilter selects orders for listing.
type OrderFilter struct {
	UserID     int64
	MerchantID int64
	Statuses   []string
	Since      *time.Time
	Limit      int
}

// ListOrders returns orders with items (events and reviews are loaded too).
func (s *Store) ListOrders(ctx context.Context, f OrderFilter) ([]Order, error) {
	if f.Limit <= 0 {
		f.Limit = 50
	}
	if f.Statuses == nil {
		f.Statuses = []string{} // a nil slice would be sent as NULL and match nothing
	}
	rows, err := s.Pool.Query(ctx, `SELECT `+orderCols+orderFrom+`
		WHERE ($1 = 0 OR o.user_id = $1) AND ($2 = 0 OR o.merchant_id = $2)
		  AND (cardinality($3::text[]) = 0 OR o.status = ANY($3)) AND ($4::timestamptz IS NULL OR o.created_at >= $4)
		ORDER BY o.created_at DESC LIMIT $5`, f.UserID, f.MerchantID, f.Statuses, f.Since, f.Limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var orders []Order
	for rows.Next() {
		o, err := scanOrder(rows)
		if err != nil {
			return nil, err
		}
		orders = append(orders, o)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if err := s.attachDetails(ctx, orders); err != nil {
		return nil, err
	}
	return orders, nil
}

// GetOrder loads a single order with items, events and review.
func (s *Store) GetOrder(ctx context.Context, id int64) (Order, error) {
	o, err := scanOrder(s.Pool.QueryRow(ctx, `SELECT `+orderCols+orderFrom+`WHERE o.id = $1`, id))
	if err != nil {
		return o, err
	}
	list := []Order{o}
	if err := s.attachDetails(ctx, list); err != nil {
		return o, err
	}
	return list[0], nil
}

func (s *Store) attachDetails(ctx context.Context, orders []Order) error {
	if len(orders) == 0 {
		return nil
	}
	ids := make([]int64, len(orders))
	pos := make(map[int64]int, len(orders))
	for i, o := range orders {
		ids[i] = o.ID
		pos[o.ID] = i
	}
	rows, err := s.Pool.Query(ctx, `SELECT order_id, id, dish_id, name, image, unit_price_cents, qty, options, options_text
		FROM order_items WHERE order_id = ANY($1) ORDER BY id`, ids)
	if err != nil {
		return err
	}
	for rows.Next() {
		var oid int64
		var it OrderItem
		var opts []byte
		if err := rows.Scan(&oid, &it.ID, &it.DishID, &it.Name, &it.Image, &it.UnitPriceCents, &it.Qty, &opts, &it.OptionsText); err != nil {
			rows.Close()
			return err
		}
		_ = json.Unmarshal(opts, &it.Options)
		orders[pos[oid]].Items = append(orders[pos[oid]].Items, it)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return err
	}
	rows, err = s.Pool.Query(ctx, `SELECT order_id, status, note, created_at FROM order_events WHERE order_id = ANY($1) ORDER BY created_at, id`, ids)
	if err != nil {
		return err
	}
	for rows.Next() {
		var oid int64
		var ev OrderEvent
		if err := rows.Scan(&oid, &ev.Status, &ev.Note, &ev.CreatedAt); err != nil {
			rows.Close()
			return err
		}
		ev.Label = domain.OrderStatus(ev.Status).Label()
		orders[pos[oid]].Events = append(orders[pos[oid]].Events, ev)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return err
	}
	rows, err = s.Pool.Query(ctx, `SELECT id, order_id, user_id, merchant_id, rating, tags, content, reply, replied_at, created_at
		FROM reviews WHERE order_id = ANY($1)`, ids)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var r Review
		if err := rows.Scan(&r.ID, &r.OrderID, &r.UserID, &r.MerchantID, &r.Rating, &r.Tags, &r.Content, &r.Reply, &r.RepliedAt, &r.CreatedAt); err != nil {
			return err
		}
		orders[pos[r.OrderID]].Review = &r
	}
	return rows.Err()
}

// NewOrderLine is a priced cart line ready to be persisted.
type NewOrderLine struct {
	DishID         int64
	Name           string
	Image          string
	UnitPriceCents int
	Qty            int
	Options        domain.Selection
	OptionsText    string
}

// NewOrder is everything needed to place an order.
type NewOrder struct {
	UserID        int64
	MerchantID    int64
	Lines         []NewOrderLine
	SubtotalCents int
	UserCouponID  *int64
	DiscountCents int
	TotalCents    int
	PaymentMethod string
	PickupAt      *time.Time
	Note          string
}

// CreateOrder persists an order atomically: it locks the merchant (for a
// sequential pickup code), charges the campus card, consumes the coupon and
// writes the first timeline event.
func (s *Store) CreateOrder(ctx context.Context, in NewOrder, now time.Time) (int64, error) {
	var orderID int64
	err := pgx.BeginFunc(ctx, s.Pool, func(tx pgx.Tx) error {
		var letter string
		var isOpen bool
		if err := tx.QueryRow(ctx, `SELECT letter, is_open FROM merchants WHERE id = $1 FOR UPDATE`, in.MerchantID).Scan(&letter, &isOpen); err != nil {
			return err
		}
		if !isOpen {
			return ErrMerchantClosed
		}
		var today int
		dayStart := StartOfDay(now)
		if err := tx.QueryRow(ctx, `SELECT count(*) FROM orders WHERE merchant_id = $1 AND created_at >= $2`, in.MerchantID, dayStart).Scan(&today); err != nil {
			return err
		}
		pickupCode := fmt.Sprintf("%s%03d", letter, 101+today)
		if in.UserCouponID != nil {
			tag, err := tx.Exec(ctx, `UPDATE user_coupons SET used_at = $3 WHERE id = $1 AND user_id = $2 AND used_at IS NULL`, *in.UserCouponID, in.UserID, now)
			if err != nil {
				return err
			}
			if tag.RowsAffected() == 0 {
				return ErrCouponUnavailable
			}
		}
		if in.PaymentMethod == "campus_card" {
			tag, err := tx.Exec(ctx, `UPDATE users SET balance_cents = balance_cents - $2 WHERE id = $1 AND balance_cents >= $2`, in.UserID, in.TotalCents)
			if err != nil {
				return err
			}
			if tag.RowsAffected() == 0 {
				return ErrInsufficientBalance
			}
		}
		items := 0
		for _, l := range in.Lines {
			items += l.Qty
		}
		err := tx.QueryRow(ctx, `INSERT INTO orders (order_no, user_id, merchant_id, status, subtotal_cents, discount_cents, total_cents, user_coupon_id,
				payment_method, paid_at, pickup_code, pickup_at, note, item_count, created_at, updated_at)
			VALUES ($1, $2, $3, 'placed', $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $9, $9) RETURNING id`,
			newOrderNo(now), in.UserID, in.MerchantID, in.SubtotalCents, in.DiscountCents, in.TotalCents, in.UserCouponID,
			in.PaymentMethod, now, pickupCode, in.PickupAt, in.Note, items).Scan(&orderID)
		if err != nil {
			return err
		}
		if in.UserCouponID != nil {
			if _, err := tx.Exec(ctx, `UPDATE user_coupons SET used_order_id = $2 WHERE id = $1`, *in.UserCouponID, orderID); err != nil {
				return err
			}
		}
		for _, l := range in.Lines {
			opts, _ := json.Marshal(l.Options)
			if _, err := tx.Exec(ctx, `INSERT INTO order_items (order_id, dish_id, name, image, unit_price_cents, qty, options, options_text)
				VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`, orderID, l.DishID, l.Name, l.Image, l.UnitPriceCents, l.Qty, opts, l.OptionsText); err != nil {
				return err
			}
		}
		payNote := "扫码支付成功"
		if in.PaymentMethod == "campus_card" {
			payNote = "校园卡支付成功"
			if _, err := tx.Exec(ctx, `INSERT INTO wallet_txns (user_id, amount_cents, kind, order_id, title, created_at)
				SELECT $1, -($2::int), 'pay', $3, m.name, $4 FROM merchants m WHERE m.id = $5`, in.UserID, in.TotalCents, orderID, now, in.MerchantID); err != nil {
				return err
			}
		}
		_, err = tx.Exec(ctx, `INSERT INTO order_events (order_id, status, note, created_at) VALUES ($1, 'placed', $2, $3)`, orderID, payNote, now)
		return err
	})
	return orderID, err
}

// ErrMerchantClosed is returned when ordering from a closed shop.
var ErrMerchantClosed = errors.New("merchant is closed")

// ErrCouponUnavailable is returned when a coupon was already used.
var ErrCouponUnavailable = errors.New("coupon unavailable")

func newOrderNo(now time.Time) string {
	n, _ := rand.Int(rand.Reader, big.NewInt(1_000_000))
	return fmt.Sprintf("CB%s%06d", now.Format("060102"), n.Int64())
}

// StartOfDay returns local midnight of t.
func StartOfDay(t time.Time) time.Time {
	y, m, d := t.Date()
	return time.Date(y, m, d, 0, 0, 0, 0, t.Location())
}

// TransitionResult describes an applied status change.
type TransitionResult struct {
	From     domain.OrderStatus
	To       domain.OrderStatus
	Refunded int
}

// Transition applies an action to an order inside a transaction, enforcing the
// state machine and refunding the campus card when required. scope limits the
// order to a merchant (merchantID > 0) or a student (userID > 0).
func (s *Store) Transition(ctx context.Context, orderID int64, action domain.Action, actor domain.Actor, merchantID, userID int64, reason string, now time.Time) (TransitionResult, error) {
	var res TransitionResult
	err := pgx.BeginFunc(ctx, s.Pool, func(tx pgx.Tx) error {
		var status string
		var oUser, oMerchant int64
		var total int
		var method string
		var couponID *int64
		err := tx.QueryRow(ctx, `SELECT status, user_id, merchant_id, total_cents, payment_method, user_coupon_id FROM orders WHERE id = $1 FOR UPDATE`, orderID).
			Scan(&status, &oUser, &oMerchant, &total, &method, &couponID)
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrNotFound
		}
		if err != nil {
			return err
		}
		if (merchantID > 0 && oMerchant != merchantID) || (userID > 0 && oUser != userID) {
			return ErrNotFound
		}
		res.From = domain.OrderStatus(status)
		to, err := domain.Next(res.From, action, actor)
		if err != nil {
			return err
		}
		res.To = to
		col := map[domain.OrderStatus]string{
			domain.StatusAccepted: "accepted_at", domain.StatusPreparing: "preparing_at", domain.StatusReady: "ready_at",
			domain.StatusCompleted: "completed_at", domain.StatusRejected: "rejected_at", domain.StatusCancelled: "cancelled_at",
		}[to]
		if _, err := tx.Exec(ctx, fmt.Sprintf(`UPDATE orders SET status = $2, %s = $3, updated_at = $3, reject_reason = CASE WHEN $4 <> '' THEN $4 ELSE reject_reason END WHERE id = $1`, col),
			orderID, string(to), now, reason); err != nil {
			return err
		}
		// Keep the timeline coherent when the merchant skips "accept" and starts cooking directly.
		if to == domain.StatusPreparing && res.From == domain.StatusPlaced {
			if _, err := tx.Exec(ctx, `UPDATE orders SET accepted_at = $2 WHERE id = $1`, orderID, now); err != nil {
				return err
			}
			if _, err := tx.Exec(ctx, `INSERT INTO order_events (order_id, status, note, created_at) VALUES ($1, 'accepted', '', $2)`, orderID, now); err != nil {
				return err
			}
		}
		note := eventNote(to, reason, method)
		if _, err := tx.Exec(ctx, `INSERT INTO order_events (order_id, status, note, created_at) VALUES ($1, $2, $3, $4)`, orderID, string(to), note, now); err != nil {
			return err
		}
		if to.Refundable() {
			res.Refunded = total
			if _, err := tx.Exec(ctx, `UPDATE orders SET refunded_cents = $2 WHERE id = $1`, orderID, total); err != nil {
				return err
			}
			if method == "campus_card" {
				if _, err := tx.Exec(ctx, `UPDATE users SET balance_cents = balance_cents + $2 WHERE id = $1`, oUser, total); err != nil {
					return err
				}
				if _, err := tx.Exec(ctx, `INSERT INTO wallet_txns (user_id, amount_cents, kind, order_id, title, created_at)
					SELECT $1, $2, 'refund', $3, m.name || ' 退款', $4 FROM merchants m WHERE m.id = $5`, oUser, total, orderID, now, oMerchant); err != nil {
					return err
				}
			}
			if couponID != nil {
				if _, err := tx.Exec(ctx, `UPDATE user_coupons SET used_at = NULL, used_order_id = NULL WHERE id = $1`, *couponID); err != nil {
					return err
				}
			}
		}
		if to == domain.StatusCompleted {
			if _, err := tx.Exec(ctx, `UPDATE dishes d SET monthly_sales = d.monthly_sales + oi.qty FROM order_items oi WHERE oi.order_id = $1 AND oi.dish_id = d.id`, orderID); err != nil {
				return err
			}
			if _, err := tx.Exec(ctx, `UPDATE merchants SET monthly_sales = monthly_sales + 1 WHERE id = $1`, oMerchant); err != nil {
				return err
			}
		}
		return nil
	})
	return res, err
}

func eventNote(to domain.OrderStatus, reason, method string) string {
	switch to {
	case domain.StatusAccepted:
		return "商家已接单，马上为你准备"
	case domain.StatusPreparing:
		return "后厨正在制作"
	case domain.StatusReady:
		return "餐品已出餐，请凭取餐码取餐"
	case domain.StatusCompleted:
		return "已取餐，祝你用餐愉快"
	case domain.StatusRejected, domain.StatusCancelled:
		refund := "款项已原路退回"
		if method == "campus_card" {
			refund = "已退回校园卡"
		}
		if reason != "" {
			return reason + " · " + refund
		}
		return refund
	}
	return ""
}

// KitchenOrder is the minimal view used to recompute queue positions and ETAs.
type KitchenOrder struct {
	ID          int64
	UserID      int64
	Status      domain.OrderStatus
	ItemCount   int
	PreparingAt *time.Time
	PickupAt    *time.Time
	OldETA      *time.Time
}

// KitchenQueue returns the merchant's orders in the kitchen, oldest first.
func (s *Store) KitchenQueue(ctx context.Context, merchantID int64) ([]KitchenOrder, error) {
	rows, err := s.Pool.Query(ctx, `SELECT id, user_id, status, item_count, preparing_at, pickup_at, estimated_ready_at FROM orders
		WHERE merchant_id = $1 AND status IN ('placed','accepted','preparing')
		ORDER BY CASE status WHEN 'preparing' THEN 0 ELSE 1 END, created_at, id`, merchantID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (KitchenOrder, error) {
		var k KitchenOrder
		var st string
		err := r.Scan(&k.ID, &k.UserID, &st, &k.ItemCount, &k.PreparingAt, &k.PickupAt, &k.OldETA)
		k.Status = domain.OrderStatus(st)
		return k, err
	})
}

// SetETAs stores the recomputed estimated ready times.
func (s *Store) SetETAs(ctx context.Context, etas map[int64]time.Time) error {
	if len(etas) == 0 {
		return nil
	}
	batch := &pgx.Batch{}
	for id, t := range etas {
		batch.Queue(`UPDATE orders SET estimated_ready_at = $2 WHERE id = $1`, id, t)
	}
	return s.Pool.SendBatch(ctx, batch).Close()
}

// RecentUserOrderID returns the user's latest order id (used by the AI to report status).
func (s *Store) RecentUserOrderID(ctx context.Context, userID int64) (int64, error) {
	var id int64
	err := s.Pool.QueryRow(ctx, `SELECT id FROM orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`, userID).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, ErrNotFound
	}
	return id, err
}
