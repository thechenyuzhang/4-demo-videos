package domain

import (
	"math"
	"time"
)

// Kitchen describes the throughput of a merchant's kitchen.
type Kitchen struct {
	Capacity       int // orders cooked in parallel
	AvgPrepMinutes int // minutes per batch
}

func (k Kitchen) normalized() Kitchen {
	if k.Capacity < 1 {
		k.Capacity = 1
	}
	if k.AvgPrepMinutes < 1 {
		k.AvgPrepMinutes = 1
	}
	return k
}

// WaitMinutes estimates how long a new order would wait given the number of
// orders already in the kitchen queue: orders are cooked in batches of
// Capacity, each batch taking AvgPrepMinutes.
func (k Kitchen) WaitMinutes(queueAhead int) int {
	k = k.normalized()
	if queueAhead < 0 {
		queueAhead = 0
	}
	batches := queueAhead/k.Capacity + 1
	return batches * k.AvgPrepMinutes
}

// ItemsSurcharge adds a minute for every two items beyond the first two.
func ItemsSurcharge(items int) int {
	if items <= 2 {
		return 0
	}
	return int(math.Ceil(float64(items-2) / 2))
}

// EstimateReady computes when an order will be ready.
//   - status preparing: started + prep time
//   - otherwise: now + queue wait
//
// A scheduled pickup time later than the estimate wins.
func (k Kitchen) EstimateReady(now time.Time, status OrderStatus, queueAhead, items int, preparingAt, pickupAt *time.Time) time.Time {
	k = k.normalized()
	var eta time.Time
	switch status {
	case StatusPreparing:
		start := now
		if preparingAt != nil {
			start = *preparingAt
		}
		eta = start.Add(time.Duration(k.AvgPrepMinutes+ItemsSurcharge(items)) * time.Minute)
		if eta.Before(now.Add(time.Minute)) {
			eta = now.Add(time.Minute)
		}
	default:
		eta = now.Add(time.Duration(k.WaitMinutes(queueAhead)+ItemsSurcharge(items)) * time.Minute)
	}
	if pickupAt != nil && pickupAt.After(eta) {
		eta = *pickupAt
	}
	return eta.Truncate(time.Second)
}

// WaitLevel buckets a wait in minutes for the coloured badge in the app.
func WaitLevel(minutes int) string {
	switch {
	case minutes <= 10:
		return "fast"
	case minutes <= 20:
		return "normal"
	default:
		return "busy"
	}
}
