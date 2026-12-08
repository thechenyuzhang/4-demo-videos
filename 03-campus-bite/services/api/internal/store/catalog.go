package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"campusbite/api/internal/domain"
)

// Store bundles all queries around a pgx pool.
type Store struct {
	Pool *pgxpool.Pool
}

// New returns a Store.
func New(pool *pgxpool.Pool) *Store { return &Store{Pool: pool} }

// Querier is satisfied by both *pgxpool.Pool and pgx.Tx.
type Querier interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

const merchantCols = `m.id, m.slug, m.name, m.category, m.letter, m.location, m.description, m.notice, m.banner, m.logo,
	m.tags, m.distance_m, m.open_time, m.close_time, m.is_open, m.prep_capacity, m.avg_prep_minutes, m.min_order_cents,
	CASE WHEN m.rating_count = 0 THEN 5.0 ELSE round(m.rating_sum::numeric / m.rating_count, 1)::float8 END,
	m.rating_count, m.monthly_sales, m.sort`

func scanMerchant(row pgx.Row) (Merchant, error) {
	var m Merchant
	err := row.Scan(&m.ID, &m.Slug, &m.Name, &m.Category, &m.Letter, &m.Location, &m.Description, &m.Notice, &m.Banner, &m.Logo,
		&m.Tags, &m.DistanceM, &m.OpenTime, &m.CloseTime, &m.IsOpen, &m.PrepCapacity, &m.AvgPrepMinutes, &m.MinOrderCents,
		&m.Rating, &m.RatingCount, &m.MonthlySales, &m.Sort)
	if errors.Is(err, pgx.ErrNoRows) {
		return m, ErrNotFound
	}
	return m, err
}

// ListMerchants returns all merchants ordered for the home screen.
func (s *Store) ListMerchants(ctx context.Context) ([]Merchant, error) {
	rows, err := s.Pool.Query(ctx, `SELECT `+merchantCols+` FROM merchants m ORDER BY m.sort, m.id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Merchant
	for rows.Next() {
		m, err := scanMerchant(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, m)
	}
	return out, rows.Err()
}

// GetMerchant loads a merchant by id.
func (s *Store) GetMerchant(ctx context.Context, q Querier, id int64) (Merchant, error) {
	if q == nil {
		q = s.Pool
	}
	return scanMerchant(q.QueryRow(ctx, `SELECT `+merchantCols+` FROM merchants m WHERE m.id = $1`, id))
}

// QueueLengths returns the number of orders in the kitchen queue per merchant.
func (s *Store) QueueLengths(ctx context.Context) (map[int64]int, error) {
	rows, err := s.Pool.Query(ctx, `SELECT merchant_id, count(*) FROM orders
		WHERE status IN ('placed','accepted','preparing') GROUP BY merchant_id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[int64]int{}
	for rows.Next() {
		var id int64
		var n int
		if err := rows.Scan(&id, &n); err != nil {
			return nil, err
		}
		out[id] = n
	}
	return out, rows.Err()
}

// StoreSettings is the merchant-editable subset of a merchant.
type StoreSettings struct {
	IsOpen         *bool   `json:"is_open"`
	PrepCapacity   *int    `json:"prep_capacity"`
	AvgPrepMinutes *int    `json:"avg_prep_minutes"`
	Notice         *string `json:"notice"`
}

// UpdateStoreSettings patches the merchant's operational settings.
func (s *Store) UpdateStoreSettings(ctx context.Context, id int64, in StoreSettings) (Merchant, error) {
	_, err := s.Pool.Exec(ctx, `UPDATE merchants SET
		is_open = COALESCE($2, is_open),
		prep_capacity = COALESCE($3, prep_capacity),
		avg_prep_minutes = COALESCE($4, avg_prep_minutes),
		notice = COALESCE($5, notice),
		updated_at = now()
		WHERE id = $1`, id, in.IsOpen, in.PrepCapacity, in.AvgPrepMinutes, in.Notice)
	if err != nil {
		return Merchant{}, err
	}
	return s.GetMerchant(ctx, nil, id)
}

// ListBanners returns home banners.
func (s *Store) ListBanners(ctx context.Context) ([]Banner, error) {
	rows, err := s.Pool.Query(ctx, `SELECT id, title, subtitle, image, merchant_id, action, sort FROM banners ORDER BY sort, id`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (Banner, error) {
		var b Banner
		err := r.Scan(&b.ID, &b.Title, &b.Subtitle, &b.Image, &b.MerchantID, &b.Action, &b.Sort)
		return b, err
	})
}

const dishCols = `d.id, d.merchant_id, d.category_id, d.slug, d.name, d.description, d.price_cents, d.original_price_cents, d.image,
	d.tags, d.spicy, d.calories, d.options, d.is_sold_out, d.monthly_sales, d.sort, d.updated_at, m.name, COALESCE(c.name, '')`

const dishFrom = ` FROM dishes d JOIN merchants m ON m.id = d.merchant_id LEFT JOIN menu_categories c ON c.id = d.category_id `

func scanDish(row pgx.Row) (Dish, error) {
	var d Dish
	var opts []byte
	err := row.Scan(&d.ID, &d.MerchantID, &d.CategoryID, &d.Slug, &d.Name, &d.Description, &d.PriceCents, &d.OriginalPriceCents, &d.Image,
		&d.Tags, &d.Spicy, &d.Calories, &opts, &d.IsSoldOut, &d.MonthlySales, &d.Sort, &d.UpdatedAt, &d.MerchantName, &d.CategoryName)
	if errors.Is(err, pgx.ErrNoRows) {
		return d, ErrNotFound
	}
	if err != nil {
		return d, err
	}
	if err := json.Unmarshal(opts, &d.Options); err != nil {
		return d, fmt.Errorf("dish %d options: %w", d.ID, err)
	}
	if d.Options == nil {
		d.Options = []domain.OptionGroup{}
	}
	if d.Tags == nil {
		d.Tags = []string{}
	}
	return d, nil
}

func collectDishes(rows pgx.Rows) ([]Dish, error) {
	defer rows.Close()
	var out []Dish
	for rows.Next() {
		d, err := scanDish(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, d)
	}
	return out, rows.Err()
}

// GetDish loads one dish.
func (s *Store) GetDish(ctx context.Context, id int64) (Dish, error) {
	return scanDish(s.Pool.QueryRow(ctx, `SELECT `+dishCols+dishFrom+`WHERE d.id = $1`, id))
}

// GetDishes loads several dishes by id.
func (s *Store) GetDishes(ctx context.Context, ids []int64) (map[int64]Dish, error) {
	rows, err := s.Pool.Query(ctx, `SELECT `+dishCols+dishFrom+`WHERE d.id = ANY($1)`, ids)
	if err != nil {
		return nil, err
	}
	list, err := collectDishes(rows)
	if err != nil {
		return nil, err
	}
	out := make(map[int64]Dish, len(list))
	for _, d := range list {
		out[d.ID] = d
	}
	return out, nil
}

// AllDishes returns every dish (used by search and AI recommendations).
func (s *Store) AllDishes(ctx context.Context) ([]Dish, error) {
	rows, err := s.Pool.Query(ctx, `SELECT `+dishCols+dishFrom+`ORDER BY d.merchant_id, d.sort, d.id`)
	if err != nil {
		return nil, err
	}
	return collectDishes(rows)
}

// Menu returns the categories of a merchant with their dishes.
func (s *Store) Menu(ctx context.Context, merchantID int64) ([]Category, error) {
	rows, err := s.Pool.Query(ctx, `SELECT id, merchant_id, name, icon, sort FROM menu_categories WHERE merchant_id = $1 ORDER BY sort, id`, merchantID)
	if err != nil {
		return nil, err
	}
	cats, err := pgx.CollectRows(rows, func(r pgx.CollectableRow) (Category, error) {
		var c Category
		err := r.Scan(&c.ID, &c.MerchantID, &c.Name, &c.Icon, &c.Sort)
		c.Dishes = []Dish{}
		return c, err
	})
	if err != nil {
		return nil, err
	}
	drows, err := s.Pool.Query(ctx, `SELECT `+dishCols+dishFrom+`WHERE d.merchant_id = $1 ORDER BY d.sort, d.id`, merchantID)
	if err != nil {
		return nil, err
	}
	dishes, err := collectDishes(drows)
	if err != nil {
		return nil, err
	}
	idx := map[int64]int{}
	for i, c := range cats {
		idx[c.ID] = i
	}
	var uncategorised []Dish
	for _, d := range dishes {
		if d.CategoryID != nil {
			if i, ok := idx[*d.CategoryID]; ok {
				cats[i].Dishes = append(cats[i].Dishes, d)
				continue
			}
		}
		uncategorised = append(uncategorised, d)
	}
	if len(uncategorised) > 0 {
		cats = append(cats, Category{ID: 0, MerchantID: merchantID, Name: "其他", Icon: "🍽️", Sort: 999, Dishes: uncategorised})
	}
	return cats, nil
}

// DishInput is the payload used to create or update a dish.
type DishInput struct {
	CategoryID         *int64               `json:"category_id"`
	Name               *string              `json:"name"`
	Description        *string              `json:"description"`
	PriceCents         *int                 `json:"price_cents"`
	OriginalPriceCents *int                 `json:"original_price_cents"`
	Image              *string              `json:"image"`
	Tags               []string             `json:"tags"`
	Spicy              *int                 `json:"spicy"`
	Calories           *int                 `json:"calories"`
	Options            []domain.OptionGroup `json:"options"`
	IsSoldOut          *bool                `json:"is_sold_out"`
	Sort               *int                 `json:"sort"`
}

// Validate checks the user-supplied fields of a dish.
func (in DishInput) Validate(creating bool) error {
	if creating && (in.Name == nil || in.PriceCents == nil) {
		return errors.New("菜品名称和价格必填")
	}
	if in.Name != nil && strings.TrimSpace(*in.Name) == "" {
		return errors.New("菜品名称不能为空")
	}
	if in.PriceCents != nil && (*in.PriceCents <= 0 || *in.PriceCents > 100000) {
		return errors.New("价格需在 ¥0.01 – ¥1000 之间")
	}
	if in.Spicy != nil && (*in.Spicy < 0 || *in.Spicy > 3) {
		return errors.New("辣度需在 0–3 之间")
	}
	for _, g := range in.Options {
		if g.Name == "" || len(g.Choices) == 0 || (g.Type != "single" && g.Type != "multi") {
			return errors.New("规格配置不完整")
		}
	}
	return nil
}

// CreateDish inserts a dish for a merchant.
func (s *Store) CreateDish(ctx context.Context, merchantID int64, in DishInput) (Dish, error) {
	opts := in.Options
	if opts == nil {
		opts = []domain.OptionGroup{}
	}
	optJSON, _ := json.Marshal(opts)
	tags := in.Tags
	if tags == nil {
		tags = []string{}
	}
	var id int64
	err := s.Pool.QueryRow(ctx, `INSERT INTO dishes (merchant_id, category_id, name, description, price_cents, original_price_cents, image, tags, spicy, calories, options, is_sold_out, sort)
		VALUES ($1, $2, $3, COALESCE($4, ''), $5, $6, COALESCE($7, ''), $8, COALESCE($9, 0), COALESCE($10, 0), $11, COALESCE($12, false),
		        COALESCE($13, (SELECT COALESCE(max(sort), 0) + 1 FROM dishes WHERE merchant_id = $1)))
		RETURNING id`,
		merchantID, in.CategoryID, strings.TrimSpace(*in.Name), in.Description, in.PriceCents, in.OriginalPriceCents, in.Image, tags,
		in.Spicy, in.Calories, optJSON, in.IsSoldOut, in.Sort).Scan(&id)
	if err != nil {
		return Dish{}, err
	}
	return s.GetDish(ctx, id)
}

// UpdateDish patches a dish owned by merchantID.
func (s *Store) UpdateDish(ctx context.Context, merchantID, id int64, in DishInput) (Dish, error) {
	var optJSON []byte
	if in.Options != nil {
		optJSON, _ = json.Marshal(in.Options)
	}
	var name *string
	if in.Name != nil {
		n := strings.TrimSpace(*in.Name)
		name = &n
	}
	tag, err := s.Pool.Exec(ctx, `UPDATE dishes SET
		category_id = COALESCE($3, category_id),
		name = COALESCE($4, name),
		description = COALESCE($5, description),
		price_cents = COALESCE($6, price_cents),
		original_price_cents = CASE WHEN $7::int = -1 THEN NULL ELSE COALESCE($7, original_price_cents) END,
		image = COALESCE($8, image),
		tags = COALESCE($9, tags),
		spicy = COALESCE($10, spicy),
		calories = COALESCE($11, calories),
		options = COALESCE($12, options),
		is_sold_out = COALESCE($13, is_sold_out),
		sort = COALESCE($14, sort),
		updated_at = now()
		WHERE id = $1 AND merchant_id = $2`,
		id, merchantID, in.CategoryID, name, in.Description, in.PriceCents, in.OriginalPriceCents, in.Image, in.Tags,
		in.Spicy, in.Calories, optJSON, in.IsSoldOut, in.Sort)
	if err != nil {
		return Dish{}, err
	}
	if tag.RowsAffected() == 0 {
		return Dish{}, ErrNotFound
	}
	return s.GetDish(ctx, id)
}

// DeleteDish removes a dish owned by merchantID. Order items keep their snapshot.
func (s *Store) DeleteDish(ctx context.Context, merchantID, id int64) error {
	tag, err := s.Pool.Exec(ctx, `DELETE FROM dishes WHERE id = $1 AND merchant_id = $2`, id, merchantID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// CreateCategory adds a menu category.
func (s *Store) CreateCategory(ctx context.Context, merchantID int64, name, icon string) (Category, error) {
	c := Category{MerchantID: merchantID, Name: name, Icon: icon, Dishes: []Dish{}}
	err := s.Pool.QueryRow(ctx, `INSERT INTO menu_categories (merchant_id, name, icon, sort)
		VALUES ($1, $2, $3, (SELECT COALESCE(max(sort), 0) + 1 FROM menu_categories WHERE merchant_id = $1)) RETURNING id, sort`,
		merchantID, name, icon).Scan(&c.ID, &c.Sort)
	return c, err
}

// UpdateCategory renames a category.
func (s *Store) UpdateCategory(ctx context.Context, merchantID, id int64, name, icon *string) error {
	tag, err := s.Pool.Exec(ctx, `UPDATE menu_categories SET name = COALESCE($3, name), icon = COALESCE($4, icon) WHERE id = $1 AND merchant_id = $2`,
		id, merchantID, name, icon)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// DeleteCategory removes a category; its dishes become uncategorised.
func (s *Store) DeleteCategory(ctx context.Context, merchantID, id int64) error {
	tag, err := s.Pool.Exec(ctx, `DELETE FROM menu_categories WHERE id = $1 AND merchant_id = $2`, id, merchantID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// ImageLibrary lists distinct image paths already used by dishes.
func (s *Store) ImageLibrary(ctx context.Context) ([]string, error) {
	rows, err := s.Pool.Query(ctx, `SELECT DISTINCT image FROM dishes WHERE image <> '' ORDER BY image`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[string])
}
