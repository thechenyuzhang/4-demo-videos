package domain

import "time"

// Coupon is a fixed-amount voucher with a minimum spend.
type Coupon struct {
	UserCouponID  int64
	Title         string
	DiscountCents int
	MinSpendCents int
	MerchantID    *int64
	ValidUntil    time.Time
	Used          bool
}

// Applicable reports whether the coupon can be used for an order.
func (c Coupon) Applicable(merchantID int64, subtotal int, now time.Time) bool {
	if c.Used || now.After(c.ValidUntil) || subtotal < c.MinSpendCents {
		return false
	}
	return c.MerchantID == nil || *c.MerchantID == merchantID
}

// BestCoupon picks the applicable coupon with the largest discount.
func BestCoupon(coupons []Coupon, merchantID int64, subtotal int, now time.Time) (Coupon, bool) {
	var best Coupon
	found := false
	for _, c := range coupons {
		if !c.Applicable(merchantID, subtotal, now) {
			continue
		}
		if !found || c.DiscountCents > best.DiscountCents {
			best, found = c, true
		}
	}
	return best, found
}

// Total returns the payable amount after a discount; it never goes below ¥0.01.
func Total(subtotal, discount int) (payable, applied int) {
	applied = min(discount, subtotal-1)
	if applied < 0 {
		applied = 0
	}
	return subtotal - applied, applied
}
