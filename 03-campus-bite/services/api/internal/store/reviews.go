package store

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
)

// ErrAlreadyReviewed is returned when an order already has a review.
var ErrAlreadyReviewed = errors.New("order already reviewed")

// ErrNotReviewable is returned when the order is not completed yet.
var ErrNotReviewable = errors.New("order not completed")

// CreateReview stores a review for a completed order and refreshes the merchant rating.
func (s *Store) CreateReview(ctx context.Context, userID, orderID int64, rating int, tags []string, content string, now time.Time) (Review, error) {
	var r Review
	err := pgx.BeginFunc(ctx, s.Pool, func(tx pgx.Tx) error {
		var status string
		var merchantID int64
		err := tx.QueryRow(ctx, `SELECT status, merchant_id FROM orders WHERE id = $1 AND user_id = $2`, orderID, userID).Scan(&status, &merchantID)
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrNotFound
		}
		if err != nil {
			return err
		}
		if status != "completed" {
			return ErrNotReviewable
		}
		if tags == nil {
			tags = []string{}
		}
		err = tx.QueryRow(ctx, `INSERT INTO reviews (order_id, user_id, merchant_id, rating, tags, content, created_at)
			VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (order_id) DO NOTHING RETURNING id`,
			orderID, userID, merchantID, rating, tags, content, now).Scan(&r.ID)
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrAlreadyReviewed
		}
		if err != nil {
			return err
		}
		r = Review{ID: r.ID, OrderID: orderID, UserID: userID, MerchantID: merchantID, Rating: rating, Tags: tags, Content: content, CreatedAt: now}
		_, err = tx.Exec(ctx, `UPDATE merchants SET rating_sum = rating_sum + $2, rating_count = rating_count + 1 WHERE id = $1`, merchantID, rating)
		return err
	})
	return r, err
}

// ReviewFilter selects reviews.
type ReviewFilter struct {
	MerchantID int64
	Unreplied  bool
	Limit      int
}

// ListReviews returns reviews with the reviewer name and ordered items.
func (s *Store) ListReviews(ctx context.Context, f ReviewFilter) ([]Review, error) {
	if f.Limit <= 0 {
		f.Limit = 30
	}
	rows, err := s.Pool.Query(ctx, `SELECT r.id, r.order_id, r.user_id, r.merchant_id, r.rating, r.tags, r.content, r.reply, r.replied_at, r.created_at,
			u.name, u.avatar,
			COALESCE((SELECT string_agg(oi.name || CASE WHEN oi.qty > 1 THEN '×' || oi.qty ELSE '' END, '、' ORDER BY oi.id) FROM order_items oi WHERE oi.order_id = r.order_id), '')
		FROM reviews r JOIN users u ON u.id = r.user_id
		WHERE r.merchant_id = $1 AND (NOT $2 OR r.reply = '')
		ORDER BY r.created_at DESC LIMIT $3`, f.MerchantID, f.Unreplied, f.Limit)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (Review, error) {
		var v Review
		err := r.Scan(&v.ID, &v.OrderID, &v.UserID, &v.MerchantID, &v.Rating, &v.Tags, &v.Content, &v.Reply, &v.RepliedAt, &v.CreatedAt,
			&v.UserName, &v.UserAvatar, &v.Items)
		return v, err
	})
}

// ReviewSummary aggregates ratings for a merchant.
type ReviewSummary struct {
	Average      float64     `json:"average"`
	Count        int         `json:"count"`
	Distribution map[int]int `json:"distribution"`
	TopTags      []TagCount  `json:"top_tags"`
	Unreplied    int         `json:"unreplied"`
}

// TagCount is a review tag with its frequency.
type TagCount struct {
	Tag   string `json:"tag"`
	Count int    `json:"count"`
}

// SummarizeReviews computes the rating distribution and top tags.
func (s *Store) SummarizeReviews(ctx context.Context, merchantID int64) (ReviewSummary, error) {
	sum := ReviewSummary{Distribution: map[int]int{1: 0, 2: 0, 3: 0, 4: 0, 5: 0}, TopTags: []TagCount{}}
	rows, err := s.Pool.Query(ctx, `SELECT rating, count(*) FROM reviews WHERE merchant_id = $1 GROUP BY rating`, merchantID)
	if err != nil {
		return sum, err
	}
	total := 0
	for rows.Next() {
		var rating, n int
		if err := rows.Scan(&rating, &n); err != nil {
			rows.Close()
			return sum, err
		}
		sum.Distribution[rating] = n
		sum.Count += n
		total += rating * n
	}
	rows.Close()
	if sum.Count > 0 {
		sum.Average = float64(int(float64(total)/float64(sum.Count)*10+0.5)) / 10
	}
	rows, err = s.Pool.Query(ctx, `SELECT tag, count(*) FROM reviews, unnest(tags) AS tag WHERE merchant_id = $1 GROUP BY tag ORDER BY count(*) DESC, tag LIMIT 8`, merchantID)
	if err != nil {
		return sum, err
	}
	tags, err := pgx.CollectRows(rows, func(r pgx.CollectableRow) (TagCount, error) {
		var t TagCount
		err := r.Scan(&t.Tag, &t.Count)
		return t, err
	})
	if err != nil {
		return sum, err
	}
	sum.TopTags = tags
	err = s.Pool.QueryRow(ctx, `SELECT count(*) FROM reviews WHERE merchant_id = $1 AND reply = ''`, merchantID).Scan(&sum.Unreplied)
	return sum, err
}

// ReplyReview stores the merchant's reply.
func (s *Store) ReplyReview(ctx context.Context, merchantID, reviewID int64, reply string, now time.Time) (Review, error) {
	var r Review
	err := s.Pool.QueryRow(ctx, `UPDATE reviews SET reply = $3, replied_at = $4 WHERE id = $1 AND merchant_id = $2
		RETURNING id, order_id, user_id, merchant_id, rating, tags, content, reply, replied_at, created_at`, reviewID, merchantID, reply, now).
		Scan(&r.ID, &r.OrderID, &r.UserID, &r.MerchantID, &r.Rating, &r.Tags, &r.Content, &r.Reply, &r.RepliedAt, &r.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return r, ErrNotFound
	}
	return r, err
}
