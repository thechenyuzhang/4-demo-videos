package store

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
)

// Analytics is the merchant dashboard payload.
type Analytics struct {
	GeneratedAt time.Time      `json:"generated_at"`
	Today       KPIs           `json:"today"`
	Yesterday   KPIs           `json:"yesterday"`
	Hourly      []HourBucket   `json:"hourly"`
	Daily       []DayBucket    `json:"daily"`
	TopItems    []TopItem      `json:"top_items"`
	Statuses    map[string]int `json:"statuses"`
	Payments    map[string]int `json:"payments"`
	Reviews     ReviewSummary  `json:"reviews"`
}

// KPIs are the headline numbers for a day.
type KPIs struct {
	RevenueCents   int     `json:"revenue_cents"`
	Orders         int     `json:"orders"`
	AvgTicketCents int     `json:"avg_ticket_cents"`
	AvgPrepMinutes float64 `json:"avg_prep_minutes"`
	Rejected       int     `json:"rejected"`
	Customers      int     `json:"customers"`
}

// HourBucket is orders/revenue per hour of the day (today vs yesterday).
type HourBucket struct {
	Hour             int `json:"hour"`
	Orders           int `json:"orders"`
	RevenueCents     int `json:"revenue_cents"`
	YesterdayOrders  int `json:"yesterday_orders"`
	YesterdayRevenue int `json:"yesterday_revenue_cents"`
}

// DayBucket is the daily trend.
type DayBucket struct {
	Date         string `json:"date"`
	Orders       int    `json:"orders"`
	RevenueCents int    `json:"revenue_cents"`
}

// TopItem is a best-selling dish.
type TopItem struct {
	Name         string `json:"name"`
	Image        string `json:"image"`
	Qty          int    `json:"qty"`
	RevenueCents int    `json:"revenue_cents"`
}

// MerchantAnalytics computes the dashboard for a merchant at time now.
func (s *Store) MerchantAnalytics(ctx context.Context, merchantID int64, now time.Time) (Analytics, error) {
	today := StartOfDay(now)
	yesterday := today.AddDate(0, 0, -1)
	a := Analytics{GeneratedAt: now, Statuses: map[string]int{}, Payments: map[string]int{}}

	kpi := func(from, to time.Time) (KPIs, error) {
		var k KPIs
		err := s.Pool.QueryRow(ctx, `SELECT
				COALESCE(sum(total_cents) FILTER (WHERE status NOT IN ('rejected','cancelled')), 0),
				count(*) FILTER (WHERE status NOT IN ('rejected','cancelled')),
				COALESCE(avg(EXTRACT(EPOCH FROM ready_at - COALESCE(accepted_at, created_at))) FILTER (WHERE ready_at IS NOT NULL) / 60, 0),
				count(*) FILTER (WHERE status = 'rejected'),
				count(DISTINCT user_id)
			FROM orders WHERE merchant_id = $1 AND created_at >= $2 AND created_at < $3`, merchantID, from, to).
			Scan(&k.RevenueCents, &k.Orders, &k.AvgPrepMinutes, &k.Rejected, &k.Customers)
		if k.Orders > 0 {
			k.AvgTicketCents = k.RevenueCents / k.Orders
		}
		k.AvgPrepMinutes = float64(int(k.AvgPrepMinutes*10+0.5)) / 10
		return k, err
	}
	var err error
	if a.Today, err = kpi(today, today.AddDate(0, 0, 1)); err != nil {
		return a, err
	}
	// Yesterday up to the same time of day, for a fair comparison.
	if a.Yesterday, err = kpi(yesterday, yesterday.Add(now.Sub(today))); err != nil {
		return a, err
	}

	a.Hourly = make([]HourBucket, 24)
	for h := range a.Hourly {
		a.Hourly[h].Hour = h
	}
	start := today.AddDate(0, 0, -13)
	a.Daily = make([]DayBucket, 14)
	dayIdx := map[string]int{}
	for i := range a.Daily {
		a.Daily[i].Date = start.AddDate(0, 0, i).Format("2006-01-02")
		dayIdx[a.Daily[i].Date] = i
	}
	// Group by absolute hour in SQL, then bucket into local hours/days in Go so
	// the result is correct whatever the database session time zone is.
	rows, err := s.Pool.Query(ctx, `SELECT date_trunc('hour', created_at), count(*), COALESCE(sum(total_cents), 0)
		FROM orders WHERE merchant_id = $1 AND created_at >= $2 AND status NOT IN ('rejected','cancelled')
		GROUP BY 1`, merchantID, start)
	if err != nil {
		return a, err
	}
	for rows.Next() {
		var at time.Time
		var n, rev int
		if err := rows.Scan(&at, &n, &rev); err != nil {
			rows.Close()
			return a, err
		}
		at = at.In(now.Location())
		if i, ok := dayIdx[at.Format("2006-01-02")]; ok {
			a.Daily[i].Orders += n
			a.Daily[i].RevenueCents += rev
		}
		switch {
		case !at.Before(today):
			a.Hourly[at.Hour()].Orders += n
			a.Hourly[at.Hour()].RevenueCents += rev
		case !at.Before(yesterday):
			a.Hourly[at.Hour()].YesterdayOrders += n
			a.Hourly[at.Hour()].YesterdayRevenue += rev
		}
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return a, err
	}

	rows, err = s.Pool.Query(ctx, `SELECT oi.name, max(oi.image), sum(oi.qty)::int, sum(oi.qty * oi.unit_price_cents)::int
		FROM order_items oi JOIN orders o ON o.id = oi.order_id
		WHERE o.merchant_id = $1 AND o.created_at >= $2 AND o.status NOT IN ('rejected','cancelled')
		GROUP BY oi.name ORDER BY 3 DESC, 1 LIMIT 6`, merchantID, today.AddDate(0, 0, -6))
	if err != nil {
		return a, err
	}
	a.TopItems, err = pgx.CollectRows(rows, func(r pgx.CollectableRow) (TopItem, error) {
		var t TopItem
		err := r.Scan(&t.Name, &t.Image, &t.Qty, &t.RevenueCents)
		return t, err
	})
	if err != nil {
		return a, err
	}

	rows, err = s.Pool.Query(ctx, `SELECT status, count(*) FROM orders WHERE merchant_id = $1 AND created_at >= $2 GROUP BY status`, merchantID, today)
	if err != nil {
		return a, err
	}
	for rows.Next() {
		var st string
		var n int
		if err := rows.Scan(&st, &n); err != nil {
			rows.Close()
			return a, err
		}
		a.Statuses[st] = n
	}
	rows.Close()

	rows, err = s.Pool.Query(ctx, `SELECT payment_method, count(*) FROM orders WHERE merchant_id = $1 AND created_at >= $2 GROUP BY 1`, merchantID, today.AddDate(0, 0, -6))
	if err != nil {
		return a, err
	}
	for rows.Next() {
		var m string
		var n int
		if err := rows.Scan(&m, &n); err != nil {
			rows.Close()
			return a, err
		}
		a.Payments[m] = n
	}
	rows.Close()

	a.Reviews, err = s.SummarizeReviews(ctx, merchantID)
	return a, err
}
