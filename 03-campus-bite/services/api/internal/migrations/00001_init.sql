-- +goose Up
-- +goose StatementBegin
CREATE TABLE merchants (
    id               BIGSERIAL PRIMARY KEY,
    slug             TEXT        NOT NULL UNIQUE,
    name             TEXT        NOT NULL,
    category         TEXT        NOT NULL,
    letter           TEXT        NOT NULL,
    location         TEXT        NOT NULL,
    description      TEXT        NOT NULL,
    notice           TEXT        NOT NULL DEFAULT '',
    banner           TEXT        NOT NULL,
    logo             TEXT        NOT NULL,
    tags             TEXT[]      NOT NULL DEFAULT '{}',
    distance_m       INT         NOT NULL DEFAULT 200,
    open_time        TEXT        NOT NULL DEFAULT '07:00',
    close_time       TEXT        NOT NULL DEFAULT '21:30',
    is_open          BOOLEAN     NOT NULL DEFAULT TRUE,
    prep_capacity    INT         NOT NULL DEFAULT 3 CHECK (prep_capacity BETWEEN 1 AND 20),
    avg_prep_minutes INT         NOT NULL DEFAULT 6 CHECK (avg_prep_minutes BETWEEN 1 AND 60),
    min_order_cents  INT         NOT NULL DEFAULT 0,
    rating_sum       INT         NOT NULL DEFAULT 0,
    rating_count     INT         NOT NULL DEFAULT 0,
    monthly_sales    INT         NOT NULL DEFAULT 0,
    sort             INT         NOT NULL DEFAULT 0,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE users (
    id            BIGSERIAL PRIMARY KEY,
    role          TEXT        NOT NULL CHECK (role IN ('student', 'merchant', 'admin')),
    username      TEXT        NOT NULL UNIQUE,
    password_hash TEXT        NOT NULL,
    name          TEXT        NOT NULL,
    avatar        TEXT        NOT NULL DEFAULT '',
    college       TEXT        NOT NULL DEFAULT '',
    balance_cents INT         NOT NULL DEFAULT 0 CHECK (balance_cents >= 0),
    merchant_id   BIGINT      REFERENCES merchants (id) ON DELETE SET NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE menu_categories (
    id          BIGSERIAL PRIMARY KEY,
    merchant_id BIGINT NOT NULL REFERENCES merchants (id) ON DELETE CASCADE,
    name        TEXT   NOT NULL,
    icon        TEXT   NOT NULL DEFAULT '',
    sort        INT    NOT NULL DEFAULT 0
);
CREATE INDEX menu_categories_merchant_idx ON menu_categories (merchant_id, sort);

CREATE TABLE dishes (
    id                   BIGSERIAL PRIMARY KEY,
    merchant_id          BIGINT      NOT NULL REFERENCES merchants (id) ON DELETE CASCADE,
    category_id          BIGINT      REFERENCES menu_categories (id) ON DELETE SET NULL,
    slug                 TEXT        NOT NULL DEFAULT '',
    name                 TEXT        NOT NULL,
    description          TEXT        NOT NULL DEFAULT '',
    price_cents          INT         NOT NULL CHECK (price_cents > 0),
    original_price_cents INT,
    image                TEXT        NOT NULL DEFAULT '',
    tags                 TEXT[]      NOT NULL DEFAULT '{}',
    spicy                INT         NOT NULL DEFAULT 0 CHECK (spicy BETWEEN 0 AND 3),
    calories             INT         NOT NULL DEFAULT 0,
    options              JSONB       NOT NULL DEFAULT '[]',
    is_sold_out          BOOLEAN     NOT NULL DEFAULT FALSE,
    monthly_sales        INT         NOT NULL DEFAULT 0,
    sort                 INT         NOT NULL DEFAULT 0,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX dishes_merchant_idx ON dishes (merchant_id, sort);

CREATE TABLE banners (
    id          BIGSERIAL PRIMARY KEY,
    title       TEXT NOT NULL,
    subtitle    TEXT NOT NULL DEFAULT '',
    image       TEXT NOT NULL,
    merchant_id BIGINT REFERENCES merchants (id) ON DELETE SET NULL,
    action      TEXT NOT NULL DEFAULT '',
    sort        INT  NOT NULL DEFAULT 0
);

CREATE TABLE coupons (
    id              BIGSERIAL PRIMARY KEY,
    title           TEXT        NOT NULL,
    description     TEXT        NOT NULL DEFAULT '',
    discount_cents  INT         NOT NULL CHECK (discount_cents > 0),
    min_spend_cents INT         NOT NULL DEFAULT 0,
    merchant_id     BIGINT      REFERENCES merchants (id) ON DELETE CASCADE,
    valid_until     TIMESTAMPTZ NOT NULL
);

CREATE TABLE orders (
    id                 BIGSERIAL PRIMARY KEY,
    order_no           TEXT        NOT NULL UNIQUE,
    user_id            BIGINT      NOT NULL REFERENCES users (id),
    merchant_id        BIGINT      NOT NULL REFERENCES merchants (id),
    status             TEXT        NOT NULL CHECK (status IN ('placed', 'accepted', 'preparing', 'ready', 'completed', 'rejected', 'cancelled')),
    subtotal_cents     INT         NOT NULL,
    discount_cents     INT         NOT NULL DEFAULT 0,
    total_cents        INT         NOT NULL,
    user_coupon_id     BIGINT,
    payment_method     TEXT        NOT NULL CHECK (payment_method IN ('campus_card', 'qr')),
    paid_at            TIMESTAMPTZ,
    pickup_code        TEXT        NOT NULL,
    pickup_at          TIMESTAMPTZ,
    note               TEXT        NOT NULL DEFAULT '',
    item_count         INT         NOT NULL DEFAULT 0,
    estimated_ready_at TIMESTAMPTZ,
    accepted_at        TIMESTAMPTZ,
    preparing_at       TIMESTAMPTZ,
    ready_at           TIMESTAMPTZ,
    completed_at       TIMESTAMPTZ,
    rejected_at        TIMESTAMPTZ,
    cancelled_at       TIMESTAMPTZ,
    reject_reason      TEXT        NOT NULL DEFAULT '',
    refunded_cents     INT         NOT NULL DEFAULT 0,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX orders_merchant_created_idx ON orders (merchant_id, created_at DESC);
CREATE INDEX orders_user_created_idx ON orders (user_id, created_at DESC);
CREATE INDEX orders_active_idx ON orders (merchant_id, status) WHERE status IN ('placed', 'accepted', 'preparing', 'ready');

CREATE TABLE user_coupons (
    id            BIGSERIAL PRIMARY KEY,
    user_id       BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    coupon_id     BIGINT      NOT NULL REFERENCES coupons (id) ON DELETE CASCADE,
    used_order_id BIGINT      REFERENCES orders (id) ON DELETE SET NULL,
    used_at       TIMESTAMPTZ,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX user_coupons_user_idx ON user_coupons (user_id);

CREATE TABLE order_items (
    id               BIGSERIAL PRIMARY KEY,
    order_id         BIGINT NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
    dish_id          BIGINT REFERENCES dishes (id) ON DELETE SET NULL,
    name             TEXT   NOT NULL,
    image            TEXT   NOT NULL DEFAULT '',
    unit_price_cents INT    NOT NULL,
    qty              INT    NOT NULL CHECK (qty > 0),
    options          JSONB  NOT NULL DEFAULT '{}',
    options_text     TEXT   NOT NULL DEFAULT ''
);
CREATE INDEX order_items_order_idx ON order_items (order_id);
CREATE INDEX order_items_dish_idx ON order_items (dish_id);

CREATE TABLE order_events (
    id         BIGSERIAL PRIMARY KEY,
    order_id   BIGINT      NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
    status     TEXT        NOT NULL,
    note       TEXT        NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX order_events_order_idx ON order_events (order_id, created_at);

CREATE TABLE reviews (
    id          BIGSERIAL PRIMARY KEY,
    order_id    BIGINT      NOT NULL UNIQUE REFERENCES orders (id) ON DELETE CASCADE,
    user_id     BIGINT      NOT NULL REFERENCES users (id),
    merchant_id BIGINT      NOT NULL REFERENCES merchants (id),
    rating      INT         NOT NULL CHECK (rating BETWEEN 1 AND 5),
    tags        TEXT[]      NOT NULL DEFAULT '{}',
    content     TEXT        NOT NULL DEFAULT '',
    reply       TEXT        NOT NULL DEFAULT '',
    replied_at  TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX reviews_merchant_idx ON reviews (merchant_id, created_at DESC);

CREATE TABLE favorites (
    user_id     BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    merchant_id BIGINT      NOT NULL REFERENCES merchants (id) ON DELETE CASCADE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, merchant_id)
);

CREATE TABLE wallet_txns (
    id           BIGSERIAL PRIMARY KEY,
    user_id      BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    amount_cents INT         NOT NULL,
    kind         TEXT        NOT NULL CHECK (kind IN ('pay', 'refund', 'topup')),
    order_id     BIGINT      REFERENCES orders (id) ON DELETE SET NULL,
    title        TEXT        NOT NULL DEFAULT '',
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX wallet_txns_user_idx ON wallet_txns (user_id, created_at DESC);
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP TABLE IF EXISTS wallet_txns, favorites, reviews, order_events, order_items, user_coupons, orders, coupons, banners, dishes, menu_categories, users, merchants CASCADE;
-- +goose StatementEnd
