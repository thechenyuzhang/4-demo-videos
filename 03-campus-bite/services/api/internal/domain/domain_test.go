package domain

import (
	"errors"
	"testing"
	"time"
)

func TestNext(t *testing.T) {
	tests := []struct {
		name    string
		from    OrderStatus
		action  Action
		actor   Actor
		want    OrderStatus
		wantErr bool
	}{
		{"merchant accepts new order", StatusPlaced, ActionAccept, ActorMerchant, StatusAccepted, false},
		{"merchant starts accepted order", StatusAccepted, ActionStart, ActorMerchant, StatusPreparing, false},
		{"merchant may skip accept and start", StatusPlaced, ActionStart, ActorMerchant, StatusPreparing, false},
		{"merchant marks ready", StatusPreparing, ActionReady, ActorMerchant, StatusReady, false},
		{"merchant completes pickup", StatusReady, ActionComplete, ActorMerchant, StatusCompleted, false},
		{"student confirms pickup", StatusReady, ActionComplete, ActorStudent, StatusCompleted, false},
		{"merchant rejects new order", StatusPlaced, ActionReject, ActorMerchant, StatusRejected, false},
		{"merchant rejects accepted order", StatusAccepted, ActionReject, ActorMerchant, StatusRejected, false},
		{"student cancels before accept", StatusPlaced, ActionCancel, ActorStudent, StatusCancelled, false},
		{"student cannot cancel accepted", StatusAccepted, ActionCancel, ActorStudent, "", true},
		{"student cannot accept", StatusPlaced, ActionAccept, ActorStudent, "", true},
		{"cannot reject while cooking", StatusPreparing, ActionReject, ActorMerchant, "", true},
		{"cannot ready before cooking", StatusAccepted, ActionReady, ActorMerchant, "", true},
		{"completed is terminal", StatusCompleted, ActionAccept, ActorMerchant, "", true},
		{"unknown action", StatusPlaced, Action("teleport"), ActorMerchant, "", true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := Next(tt.from, tt.action, tt.actor)
			if tt.wantErr {
				if !errors.Is(err, ErrInvalidTransition) {
					t.Fatalf("want ErrInvalidTransition, got %v (%v)", err, got)
				}
				return
			}
			if err != nil || got != tt.want {
				t.Fatalf("Next() = %v, %v; want %v", got, err, tt.want)
			}
		})
	}
}

func TestStatusHelpers(t *testing.T) {
	tests := []struct {
		s          OrderStatus
		terminal   bool
		refundable bool
		label      string
	}{
		{StatusPlaced, false, false, "已下单"},
		{StatusReady, false, false, "待取餐"},
		{StatusCompleted, true, false, "已完成"},
		{StatusRejected, true, true, "已拒单"},
		{StatusCancelled, true, true, "已取消"},
	}
	for _, tt := range tests {
		if tt.s.IsTerminal() != tt.terminal || tt.s.Refundable() != tt.refundable || tt.s.Label() != tt.label {
			t.Errorf("%s: helpers mismatch", tt.s)
		}
	}
}

var noodleGroups = []OptionGroup{
	{Name: "辣度", Type: "single", Required: true, Default: "微辣", Choices: []OptionChoice{{"不辣", 0}, {"微辣", 0}, {"特辣", 0}}},
	{Name: "加料", Type: "multi", Max: 2, Choices: []OptionChoice{{"加蛋", 200}, {"加肉", 500}, {"加面", 100}}},
	{Name: "规格", Type: "single", Required: true, Choices: []OptionChoice{{"标准", 0}, {"大份", 300}}},
}

func TestNormalize(t *testing.T) {
	tests := []struct {
		name      string
		sel       Selection
		wantDelta int
		wantDesc  string
		wantErr   string
	}{
		{"defaults filled", Selection{}, 0, "微辣 / 标准", ""},
		{"multi toppings priced", Selection{"加料": {"加蛋", "加肉"}, "规格": {"大份"}}, 1000, "微辣 / 加蛋 / 加肉 / 大份", ""},
		{"duplicates collapse", Selection{"加料": {"加蛋", "加蛋"}}, 200, "微辣 / 加蛋 / 标准", ""},
		{"too many toppings", Selection{"加料": {"加蛋", "加肉", "加面"}}, 0, "", "「加料」最多选 2 项"},
		{"two spice levels", Selection{"辣度": {"不辣", "特辣"}}, 0, "", "「辣度」只能选一项"},
		{"unknown choice", Selection{"辣度": {"变态辣"}}, 0, "", "「辣度」没有「变态辣」"},
		{"unknown group", Selection{"温度": {"去冰"}}, 0, "", "未知规格「温度」"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, delta, err := Normalize(noodleGroups, tt.sel)
			if tt.wantErr != "" {
				if err == nil || err.Error() != tt.wantErr {
					t.Fatalf("err = %v, want %q", err, tt.wantErr)
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			if delta != tt.wantDelta {
				t.Errorf("delta = %d, want %d", delta, tt.wantDelta)
			}
			if d := Describe(noodleGroups, got); d != tt.wantDesc {
				t.Errorf("describe = %q, want %q", d, tt.wantDesc)
			}
		})
	}
}

func TestKeyIsOrderInsensitive(t *testing.T) {
	a := Key(noodleGroups, Selection{"加料": {"加肉", "加蛋"}, "辣度": {"微辣"}})
	b := Key(noodleGroups, Selection{"辣度": {"微辣"}, "加料": {"加蛋", "加肉"}})
	if a != b {
		t.Fatalf("keys differ: %q vs %q", a, b)
	}
}

func TestBestCoupon(t *testing.T) {
	now := time.Date(2026, 9, 1, 12, 0, 0, 0, time.UTC)
	shop := int64(7)
	other := int64(9)
	coupons := []Coupon{
		{UserCouponID: 1, DiscountCents: 300, MinSpendCents: 1500, ValidUntil: now.Add(time.Hour)},
		{UserCouponID: 2, DiscountCents: 800, MinSpendCents: 3000, ValidUntil: now.Add(time.Hour)},
		{UserCouponID: 3, DiscountCents: 500, MinSpendCents: 0, MerchantID: &other, ValidUntil: now.Add(time.Hour)},
		{UserCouponID: 4, DiscountCents: 600, MinSpendCents: 1000, MerchantID: &shop, ValidUntil: now.Add(time.Hour)},
		{UserCouponID: 5, DiscountCents: 2000, MinSpendCents: 0, ValidUntil: now.Add(-time.Hour)},
		{UserCouponID: 6, DiscountCents: 1500, MinSpendCents: 0, Used: true, ValidUntil: now.Add(time.Hour)},
	}
	tests := []struct {
		name     string
		subtotal int
		wantID   int64
		wantOK   bool
	}{
		{"below every threshold", 900, 0, false},
		{"merchant coupon wins", 1600, 4, true},
		{"big spend unlocks 8 yuan", 3200, 2, true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, ok := BestCoupon(coupons, shop, tt.subtotal, now)
			if ok != tt.wantOK || (ok && got.UserCouponID != tt.wantID) {
				t.Fatalf("BestCoupon = %d,%v; want %d,%v", got.UserCouponID, ok, tt.wantID, tt.wantOK)
			}
		})
	}
}

func TestTotal(t *testing.T) {
	tests := []struct{ subtotal, discount, payable, applied int }{
		{2000, 500, 1500, 500},
		{2000, 0, 2000, 0},
		{300, 500, 1, 299},
	}
	for _, tt := range tests {
		p, a := Total(tt.subtotal, tt.discount)
		if p != tt.payable || a != tt.applied {
			t.Errorf("Total(%d,%d) = %d,%d; want %d,%d", tt.subtotal, tt.discount, p, a, tt.payable, tt.applied)
		}
	}
}

func TestWaitMinutes(t *testing.T) {
	tests := []struct {
		name  string
		k     Kitchen
		ahead int
		want  int
	}{
		{"empty kitchen", Kitchen{3, 6}, 0, 6},
		{"fits first batch", Kitchen{3, 6}, 2, 6},
		{"second batch", Kitchen{3, 6}, 3, 12},
		{"single-burner", Kitchen{1, 5}, 4, 25},
		{"zero capacity guarded", Kitchen{0, 0}, 2, 3},
		{"negative queue guarded", Kitchen{2, 8}, -1, 8},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := tt.k.WaitMinutes(tt.ahead); got != tt.want {
				t.Fatalf("WaitMinutes = %d, want %d", got, tt.want)
			}
		})
	}
}

func TestEstimateReady(t *testing.T) {
	now := time.Date(2026, 9, 1, 12, 0, 0, 0, time.UTC)
	k := Kitchen{Capacity: 2, AvgPrepMinutes: 8}
	started := now.Add(-5 * time.Minute)
	longAgo := now.Add(-30 * time.Minute)
	later := now.Add(45 * time.Minute)
	tests := []struct {
		name    string
		status  OrderStatus
		ahead   int
		items   int
		prepAt  *time.Time
		pickup  *time.Time
		wantMin float64
	}{
		{"placed, empty queue", StatusPlaced, 0, 1, nil, nil, 8},
		{"placed, behind two", StatusAccepted, 2, 1, nil, nil, 16},
		{"big order surcharge", StatusPlaced, 0, 6, nil, nil, 10},
		{"cooking for 5 min", StatusPreparing, 0, 1, &started, nil, 3},
		{"overdue clamps to 1 min", StatusPreparing, 0, 1, &longAgo, nil, 1},
		{"scheduled pickup wins", StatusPlaced, 0, 1, nil, &later, 45},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := k.EstimateReady(now, tt.status, tt.ahead, tt.items, tt.prepAt, tt.pickup)
			if m := got.Sub(now).Minutes(); m != tt.wantMin {
				t.Fatalf("eta in %.1f min, want %.1f", m, tt.wantMin)
			}
		})
	}
}

func TestWaitLevel(t *testing.T) {
	for _, tt := range []struct {
		m    int
		want string
	}{{5, "fast"}, {10, "fast"}, {15, "normal"}, {35, "busy"}} {
		if got := WaitLevel(tt.m); got != tt.want {
			t.Errorf("WaitLevel(%d) = %s, want %s", tt.m, got, tt.want)
		}
	}
}
