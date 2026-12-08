package store

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
)

const userCols = `id, role, username, name, avatar, college, balance_cents, merchant_id, created_at, password_hash`

func scanUser(row pgx.Row) (User, error) {
	var u User
	err := row.Scan(&u.ID, &u.Role, &u.Username, &u.Name, &u.Avatar, &u.College, &u.BalanceCents, &u.MerchantID, &u.CreatedAt, &u.PasswordHash)
	if errors.Is(err, pgx.ErrNoRows) {
		return u, ErrNotFound
	}
	return u, err
}

// UserByUsername loads a user for login.
func (s *Store) UserByUsername(ctx context.Context, username string) (User, error) {
	return scanUser(s.Pool.QueryRow(ctx, `SELECT `+userCols+` FROM users WHERE username = $1`, username))
}

// UserByID loads a user.
func (s *Store) UserByID(ctx context.Context, id int64) (User, error) {
	return scanUser(s.Pool.QueryRow(ctx, `SELECT `+userCols+` FROM users WHERE id = $1`, id))
}

// UserCoupons lists a student's coupons (unused first, then by value).
func (s *Store) UserCoupons(ctx context.Context, userID int64, onlyUsable bool) ([]UserCoupon, error) {
	rows, err := s.Pool.Query(ctx, `SELECT uc.id, c.id, c.title, c.description, c.discount_cents, c.min_spend_cents, c.merchant_id,
			COALESCE(m.name, ''), c.valid_until, uc.used_at
		FROM user_coupons uc JOIN coupons c ON c.id = uc.coupon_id LEFT JOIN merchants m ON m.id = c.merchant_id
		WHERE uc.user_id = $1 AND (NOT $2 OR (uc.used_at IS NULL AND c.valid_until > now()))
		ORDER BY (uc.used_at IS NOT NULL), c.discount_cents DESC, uc.id`, userID, onlyUsable)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (UserCoupon, error) {
		var c UserCoupon
		err := r.Scan(&c.ID, &c.CouponID, &c.Title, &c.Description, &c.DiscountCents, &c.MinSpendCents, &c.MerchantID,
			&c.MerchantName, &c.ValidUntil, &c.UsedAt)
		return c, err
	})
}

// Favorites returns the merchant ids a student has favourited.
func (s *Store) Favorites(ctx context.Context, userID int64) ([]int64, error) {
	rows, err := s.Pool.Query(ctx, `SELECT merchant_id FROM favorites WHERE user_id = $1 ORDER BY created_at DESC`, userID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[int64])
}

// SetFavorite adds or removes a favourite merchant.
func (s *Store) SetFavorite(ctx context.Context, userID, merchantID int64, on bool) error {
	var err error
	if on {
		_, err = s.Pool.Exec(ctx, `INSERT INTO favorites (user_id, merchant_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, userID, merchantID)
	} else {
		_, err = s.Pool.Exec(ctx, `DELETE FROM favorites WHERE user_id = $1 AND merchant_id = $2`, userID, merchantID)
	}
	return err
}

// WalletTxns lists recent campus-card transactions.
func (s *Store) WalletTxns(ctx context.Context, userID int64, limit int) ([]WalletTxn, error) {
	rows, err := s.Pool.Query(ctx, `SELECT id, amount_cents, kind, order_id, title, created_at FROM wallet_txns
		WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT $2`, userID, limit)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (WalletTxn, error) {
		var t WalletTxn
		err := r.Scan(&t.ID, &t.AmountCents, &t.Kind, &t.OrderID, &t.Title, &t.CreatedAt)
		return t, err
	})
}

// TopUp credits the campus card (mock recharge) and returns the new balance.
func (s *Store) TopUp(ctx context.Context, userID int64, cents int) (int, error) {
	var balance int
	err := pgx.BeginFunc(ctx, s.Pool, func(tx pgx.Tx) error {
		if err := tx.QueryRow(ctx, `UPDATE users SET balance_cents = balance_cents + $2 WHERE id = $1 RETURNING balance_cents`, userID, cents).Scan(&balance); err != nil {
			return err
		}
		_, err := tx.Exec(ctx, `INSERT INTO wallet_txns (user_id, amount_cents, kind, title) VALUES ($1, $2, 'topup', '校园卡充值')`, userID, cents)
		return err
	})
	return balance, err
}

// StudentStats returns simple counters for the 我的 page.
func (s *Store) StudentStats(ctx context.Context, userID int64) (orders, coupons, favorites int, err error) {
	err = s.Pool.QueryRow(ctx, `SELECT
		(SELECT count(*) FROM orders WHERE user_id = $1),
		(SELECT count(*) FROM user_coupons uc JOIN coupons c ON c.id = uc.coupon_id WHERE uc.user_id = $1 AND uc.used_at IS NULL AND c.valid_until > now()),
		(SELECT count(*) FROM favorites WHERE user_id = $1)`, userID).Scan(&orders, &coupons, &favorites)
	return
}
