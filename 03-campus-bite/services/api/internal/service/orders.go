package service

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"campusbite/api/internal/domain"
	"campusbite/api/internal/realtime"
	"campusbite/api/internal/store"
)

// PickupSlot is a selectable pickup time at checkout.
type PickupSlot struct {
	Value string `json:"value"` // "" means as soon as possible, else RFC3339
	Label string `json:"label"`
	Hint  string `json:"hint"`
}

// CheckoutPreview is everything the checkout screen needs.
type CheckoutPreview struct {
	Merchant      store.Merchant      `json:"merchant"`
	Group         CartGroup           `json:"group"`
	Coupons       []CouponOption      `json:"coupons"`
	BestCouponID  *int64              `json:"best_coupon_id"`
	Slots         []PickupSlot        `json:"slots"`
	BalanceCents  int                 `json:"balance_cents"`
	EstimatedWait int                 `json:"estimated_wait_minutes"`
	Payments      []map[string]string `json:"payment_methods"`
}

// CouponOption is a coupon with its applicability for this checkout.
type CouponOption struct {
	store.UserCoupon
	Applicable bool   `json:"applicable"`
	Reason     string `json:"reason"`
}

// Checkout prepares the checkout screen for one shop's part of the cart.
func (a *App) Checkout(ctx context.Context, uid, merchantID int64) (CheckoutPreview, error) {
	var p CheckoutPreview
	cart, err := a.GetCart(ctx, uid)
	if err != nil {
		return p, err
	}
	found := false
	for _, g := range cart.Groups {
		if g.MerchantID == merchantID {
			p.Group, found = g, true
		}
	}
	if !found || p.Group.Count == 0 {
		return p, userErr(400, "购物车里还没有这家店的菜品")
	}
	if p.Merchant, err = a.Shop(ctx, merchantID); err != nil {
		return p, err
	}
	user, err := a.Store.UserByID(ctx, uid)
	if err != nil {
		return p, err
	}
	p.BalanceCents = user.BalanceCents
	now := a.Now()
	coupons, err := a.Store.UserCoupons(ctx, uid, true)
	if err != nil {
		return p, err
	}
	var dc []domain.Coupon
	p.Coupons = []CouponOption{}
	for _, c := range coupons {
		d := c.Domain()
		opt := CouponOption{UserCoupon: c, Applicable: d.Applicable(merchantID, p.Group.SubtotalCents, now)}
		switch {
		case opt.Applicable:
		case c.MerchantID != nil && *c.MerchantID != merchantID:
			opt.Reason = "仅限「" + c.MerchantName + "」使用"
		case p.Group.SubtotalCents < c.MinSpendCents:
			opt.Reason = fmt.Sprintf("还差 ¥%.2f 可用", float64(c.MinSpendCents-p.Group.SubtotalCents)/100)
		}
		p.Coupons = append(p.Coupons, opt)
		dc = append(dc, d)
	}
	if best, ok := domain.BestCoupon(dc, merchantID, p.Group.SubtotalCents, now); ok {
		p.BestCouponID = &best.UserCouponID
	}
	p.EstimatedWait = p.Merchant.WaitMinutes
	p.Slots = pickupSlots(now, p.Merchant.WaitMinutes)
	p.Payments = []map[string]string{
		{"key": "campus_card", "name": "校园卡", "hint": fmt.Sprintf("余额 ¥%.2f", float64(user.BalanceCents)/100)},
		{"key": "qr", "name": "扫码支付", "hint": "微信 / 支付宝扫码（演示）"},
	}
	return p, nil
}

func pickupSlots(now time.Time, wait int) []PickupSlot {
	slots := []PickupSlot{{Value: "", Label: "尽快取餐", Hint: fmt.Sprintf("预计 %d 分钟后可取", wait)}}
	start := now.Add(time.Duration(wait+5) * time.Minute)
	start = start.Truncate(15 * time.Minute).Add(15 * time.Minute)
	for i := 0; i < 6; i++ {
		t := start.Add(time.Duration(i*15) * time.Minute)
		slots = append(slots, PickupSlot{Value: t.Format(time.RFC3339), Label: t.Format("15:04"), Hint: "预约取餐"})
	}
	return slots
}

// PlaceOrderInput is the checkout request.
type PlaceOrderInput struct {
	MerchantID    int64  `json:"merchant_id"`
	PickupAt      string `json:"pickup_at"`
	UserCouponID  *int64 `json:"user_coupon_id"`
	PaymentMethod string `json:"payment_method"`
	Note          string `json:"note"`
}

// PlaceOrder turns the shop's cart lines into a paid order.
func (a *App) PlaceOrder(ctx context.Context, uid int64, in PlaceOrderInput) (store.Order, error) {
	if in.PaymentMethod != "campus_card" && in.PaymentMethod != "qr" {
		return store.Order{}, userErr(400, "请选择支付方式")
	}
	if len([]rune(in.Note)) > 60 {
		return store.Order{}, userErr(400, "备注最多 60 字")
	}
	now := a.Now()
	var pickupAt *time.Time
	if in.PickupAt != "" {
		t, err := time.Parse(time.RFC3339, in.PickupAt)
		if err != nil || t.Before(now) || t.After(now.Add(6*time.Hour)) {
			return store.Order{}, userErr(400, "取餐时间无效")
		}
		pickupAt = &t
	}
	cart, err := a.GetCart(ctx, uid)
	if err != nil {
		return store.Order{}, err
	}
	var group *CartGroup
	for i := range cart.Groups {
		if cart.Groups[i].MerchantID == in.MerchantID {
			group = &cart.Groups[i]
		}
	}
	if group == nil || group.Count == 0 {
		return store.Order{}, userErr(400, "购物车里还没有这家店的菜品")
	}
	if !group.IsOpen {
		return store.Order{}, userErr(409, "店铺休息中，暂不接单")
	}
	var lines []store.NewOrderLine
	var lineIDs []string
	for _, l := range group.Lines {
		if l.SoldOut || l.Unavailable {
			return store.Order{}, userErr(409, "「%s」已售罄，请先移除", l.Name)
		}
		lines = append(lines, store.NewOrderLine{DishID: l.DishID, Name: l.Name, Image: l.Image, UnitPriceCents: l.UnitPriceCents,
			Qty: l.Qty, Options: l.Options, OptionsText: l.OptionsText})
		lineIDs = append(lineIDs, l.ID)
	}
	discount := 0
	if in.UserCouponID != nil {
		coupons, err := a.Store.UserCoupons(ctx, uid, true)
		if err != nil {
			return store.Order{}, err
		}
		ok := false
		for _, c := range coupons {
			if c.ID == *in.UserCouponID && c.Domain().Applicable(in.MerchantID, group.SubtotalCents, now) {
				discount, ok = c.DiscountCents, true
			}
		}
		if !ok {
			return store.Order{}, userErr(400, "优惠券不可用")
		}
	}
	total, applied := domain.Total(group.SubtotalCents, discount)
	id, err := a.Store.CreateOrder(ctx, store.NewOrder{
		UserID: uid, MerchantID: in.MerchantID, Lines: lines, SubtotalCents: group.SubtotalCents,
		UserCouponID: in.UserCouponID, DiscountCents: applied, TotalCents: total,
		PaymentMethod: in.PaymentMethod, PickupAt: pickupAt, Note: strings.TrimSpace(in.Note),
	}, now)
	switch {
	case errors.Is(err, store.ErrInsufficientBalance):
		return store.Order{}, userErr(402, "校园卡余额不足，请充值或使用扫码支付")
	case errors.Is(err, store.ErrMerchantClosed):
		return store.Order{}, userErr(409, "店铺休息中，暂不接单")
	case errors.Is(err, store.ErrCouponUnavailable):
		return store.Order{}, userErr(409, "优惠券已被使用")
	case err != nil:
		return store.Order{}, err
	}
	a.Metrics.OrdersCreated.WithLabelValues(in.PaymentMethod).Inc()
	if err := a.Redis.HDel(ctx, cartKey(uid), lineIDs...).Err(); err != nil {
		a.Log.Warn("clear cart after order", "err", err)
	}
	if c, err := a.GetCart(ctx, uid); err == nil {
		a.publishCart(ctx, uid, c)
	}
	a.RefreshQueue(ctx, in.MerchantID)
	order, err := a.OrderView(ctx, id)
	if err != nil {
		return order, err
	}
	a.Bus.Publish(ctx, realtime.MerchantTopic(in.MerchantID), "order.created", order)
	if in.PaymentMethod == "campus_card" {
		a.publishWallet(ctx, uid)
	}
	a.Log.Info("order placed", "order_id", id, "merchant_id", in.MerchantID, "total_cents", total, "payment", in.PaymentMethod)
	return order, nil
}

func (a *App) publishWallet(ctx context.Context, uid int64) {
	if u, err := a.Store.UserByID(ctx, uid); err == nil {
		a.Bus.Publish(ctx, realtime.UserTopic(uid), "wallet.updated", map[string]int{"balance_cents": u.BalanceCents})
	}
}

// OrderView loads an order and decorates it with its live queue position.
func (a *App) OrderView(ctx context.Context, id int64) (store.Order, error) {
	o, err := a.Store.GetOrder(ctx, id)
	if err != nil {
		return o, err
	}
	switch domain.OrderStatus(o.Status) {
	case domain.StatusPlaced, domain.StatusAccepted, domain.StatusPreparing:
		q, err := a.Store.KitchenQueue(ctx, o.MerchantID)
		if err != nil {
			return o, err
		}
		o.QueueTotal = len(q)
		for i, k := range q {
			if k.ID == o.ID {
				o.QueuePosition = i + 1
			}
		}
	}
	return o, nil
}

// Transition applies a status change requested by a merchant or student,
// then fans the update out to both sides and refreshes the kitchen queue.
func (a *App) Transition(ctx context.Context, orderID int64, action domain.Action, actor domain.Actor, merchantID, userID int64, reason string) (store.Order, error) {
	if action == domain.ActionReject && strings.TrimSpace(reason) == "" {
		reason = "商家暂时无法接单"
	}
	res, err := a.Store.Transition(ctx, orderID, action, actor, merchantID, userID, strings.TrimSpace(reason), a.Now())
	switch {
	case errors.Is(err, store.ErrNotFound):
		return store.Order{}, userErr(404, "订单不存在")
	case errors.Is(err, domain.ErrInvalidTransition):
		return store.Order{}, userErr(409, "订单状态已变化，请刷新后重试")
	case err != nil:
		return store.Order{}, err
	}
	a.Metrics.OrderTransitions.WithLabelValues(string(res.To)).Inc()
	order, err := a.OrderView(ctx, orderID)
	if err != nil {
		return order, err
	}
	a.RefreshQueue(ctx, order.MerchantID)
	order, err = a.OrderView(ctx, orderID)
	if err != nil {
		return order, err
	}
	a.Bus.Publish(ctx, realtime.UserTopic(order.UserID), "order.updated", order)
	a.Bus.Publish(ctx, realtime.MerchantTopic(order.MerchantID), "order.updated", order)
	if res.Refunded > 0 && order.PaymentMethod == "campus_card" {
		a.publishWallet(ctx, order.UserID)
	}
	a.Log.Info("order transition", "order_id", orderID, "from", res.From, "to", res.To, "actor", actor)
	return order, nil
}

// QueueUpdate is pushed to students whenever their place in line or ETA moves.
type QueueUpdate struct {
	OrderID          int64     `json:"order_id"`
	QueuePosition    int       `json:"queue_position"`
	QueueTotal       int       `json:"queue_total"`
	EstimatedReadyAt time.Time `json:"estimated_ready_at"`
}

// RefreshQueue recomputes queue positions and ETAs for a merchant's kitchen,
// persists the ETAs, pushes per-order updates and broadcasts the shop's wait.
func (a *App) RefreshQueue(ctx context.Context, merchantID int64) {
	m, err := a.Store.GetMerchant(ctx, nil, merchantID)
	if err != nil {
		a.Log.Warn("refresh queue: merchant", "err", err)
		return
	}
	q, err := a.Store.KitchenQueue(ctx, merchantID)
	if err != nil {
		a.Log.Warn("refresh queue: load", "err", err)
		return
	}
	now := a.Now()
	k := m.Kitchen()
	etas := make(map[int64]time.Time, len(q))
	for i, o := range q {
		eta := k.EstimateReady(now, o.Status, i, o.ItemCount, o.PreparingAt, o.PickupAt)
		etas[o.ID] = eta
		a.Bus.Publish(ctx, realtime.UserTopic(o.UserID), "queue.updated", QueueUpdate{OrderID: o.ID, QueuePosition: i + 1, QueueTotal: len(q), EstimatedReadyAt: eta})
	}
	if err := a.Store.SetETAs(ctx, etas); err != nil {
		a.Log.Warn("refresh queue: save", "err", err)
	}
	a.Bus.Publish(ctx, realtime.MerchantTopic(merchantID), "queue.updated", map[string]any{"queue_length": len(q)})
	a.PublishShop(ctx, merchantID)
}

// UpdateStore changes open state / capacity and re-estimates every ETA.
func (a *App) UpdateStore(ctx context.Context, merchantID int64, in store.StoreSettings) (store.Merchant, error) {
	if in.PrepCapacity != nil && (*in.PrepCapacity < 1 || *in.PrepCapacity > 20) {
		return store.Merchant{}, userErr(400, "出餐能力需在 1–20 单之间")
	}
	if in.AvgPrepMinutes != nil && (*in.AvgPrepMinutes < 1 || *in.AvgPrepMinutes > 60) {
		return store.Merchant{}, userErr(400, "平均出餐时间需在 1–60 分钟之间")
	}
	if _, err := a.Store.UpdateStoreSettings(ctx, merchantID, in); err != nil {
		return store.Merchant{}, err
	}
	a.InvalidateMerchants(ctx)
	a.RefreshQueue(ctx, merchantID)
	return a.Shop(ctx, merchantID)
}
