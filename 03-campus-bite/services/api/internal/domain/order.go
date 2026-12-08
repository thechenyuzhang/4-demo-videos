// Package domain contains the pure business rules of CampusBite: the order
// state machine, option pricing, coupons and wait-time estimation. It has no
// I/O so every rule is covered by fast table-driven tests.
package domain

import (
	"errors"
	"fmt"
)

// OrderStatus is the lifecycle state of an order.
type OrderStatus string

const (
	StatusPlaced    OrderStatus = "placed"    // 已下单（已支付，等待商家接单）
	StatusAccepted  OrderStatus = "accepted"  // 已接单
	StatusPreparing OrderStatus = "preparing" // 制作中
	StatusReady     OrderStatus = "ready"     // 待取餐
	StatusCompleted OrderStatus = "completed" // 已完成
	StatusRejected  OrderStatus = "rejected"  // 商家拒单（已退款）
	StatusCancelled OrderStatus = "cancelled" // 用户取消（已退款）
)

// ActiveStatuses are the states that still occupy the kitchen or pickup shelf.
var ActiveStatuses = []OrderStatus{StatusPlaced, StatusAccepted, StatusPreparing, StatusReady}

// KitchenStatuses are the states counted in the cooking queue.
var KitchenStatuses = []OrderStatus{StatusPlaced, StatusAccepted, StatusPreparing}

// Action is a transition requested by a merchant or a student.
type Action string

const (
	ActionAccept   Action = "accept"
	ActionStart    Action = "start"
	ActionReady    Action = "ready"
	ActionComplete Action = "complete"
	ActionReject   Action = "reject"
	ActionCancel   Action = "cancel"
)

// Actor identifies who performs a transition.
type Actor string

const (
	ActorMerchant Actor = "merchant"
	ActorStudent  Actor = "student"
)

// ErrInvalidTransition is returned when an action is not allowed in the current state.
var ErrInvalidTransition = errors.New("invalid order transition")

type transition struct {
	from  OrderStatus
	actor Actor
}

var transitions = map[Action]struct {
	allowed []transition
	to      OrderStatus
}{
	ActionAccept:   {[]transition{{StatusPlaced, ActorMerchant}}, StatusAccepted},
	ActionStart:    {[]transition{{StatusPlaced, ActorMerchant}, {StatusAccepted, ActorMerchant}}, StatusPreparing},
	ActionReady:    {[]transition{{StatusPreparing, ActorMerchant}}, StatusReady},
	ActionComplete: {[]transition{{StatusReady, ActorMerchant}, {StatusReady, ActorStudent}}, StatusCompleted},
	ActionReject:   {[]transition{{StatusPlaced, ActorMerchant}, {StatusAccepted, ActorMerchant}}, StatusRejected},
	ActionCancel:   {[]transition{{StatusPlaced, ActorStudent}}, StatusCancelled},
}

// Next returns the status reached by applying action from the current status.
func Next(current OrderStatus, action Action, actor Actor) (OrderStatus, error) {
	t, ok := transitions[action]
	if !ok {
		return "", fmt.Errorf("%w: unknown action %q", ErrInvalidTransition, action)
	}
	for _, a := range t.allowed {
		if a.from == current && a.actor == actor {
			return t.to, nil
		}
	}
	return "", fmt.Errorf("%w: %s cannot %s an order that is %s", ErrInvalidTransition, actor, action, current)
}

// IsTerminal reports whether no further transitions are possible.
func (s OrderStatus) IsTerminal() bool {
	return s == StatusCompleted || s == StatusRejected || s == StatusCancelled
}

// Refundable reports whether leaving this state must refund the payment.
func (s OrderStatus) Refundable() bool {
	return s == StatusRejected || s == StatusCancelled
}

// Label is the Chinese display label of a status.
func (s OrderStatus) Label() string {
	switch s {
	case StatusPlaced:
		return "已下单"
	case StatusAccepted:
		return "已接单"
	case StatusPreparing:
		return "制作中"
	case StatusReady:
		return "待取餐"
	case StatusCompleted:
		return "已完成"
	case StatusRejected:
		return "已拒单"
	case StatusCancelled:
		return "已取消"
	}
	return string(s)
}
