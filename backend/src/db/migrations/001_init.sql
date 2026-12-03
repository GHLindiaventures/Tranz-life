-- =============================================================================
-- TranzLife Biosciences — Clean Relational Database Schema (PostgreSQL)
-- =============================================================================
-- Conventions used across EVERY table:
--   1. Every entity table has a simple integer primary key: `id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY`.
--   2. Every foreign key clearly matches the table it points to: `customer_id -> customers(id)`,
--      `admin_id -> admins(id)`, `product_id -> products(id)`, `order_id -> orders(id)`, `certificate_id -> certificates(id)`.
--   3. Human-facing codes (`products.slug`, `orders.order_ref`, `payments.razorpay_payment_id`) are UNIQUE business keys.
--   4. Money is whole rupees (`integer`), except Razorpay's raw `payments.amount` which is paise (`integer`).
--   5. All timestamps are `timestamptz` stored in UTC.
-- =============================================================================

-- =============================================================================
-- 1. CUSTOMERS & AUTHENTICATION
-- =============================================================================

-- Registered shoppers. Each logs in via OTP (mobile phone or email; at least one required).
CREATE TABLE customers (
  id             bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  phone          text        UNIQUE CHECK (phone ~ '^[6-9][0-9]{9}$'),
  login_email    text        UNIQUE CHECK (login_email = lower(login_email)),
  name           text        NOT NULL DEFAULT '',
  email          text        NOT NULL DEFAULT '',
  gender         text        NOT NULL DEFAULT '' CHECK (gender IN ('', 'female', 'male')),
  last_login_at  timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  CHECK (phone IS NOT NULL OR login_email IS NOT NULL)
);

-- Saved delivery addresses belonging to a customer (at most one default per customer).
CREATE TABLE addresses (
  id           bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id  bigint      NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
  name         text        NOT NULL,
  phone        text        NOT NULL,
  address      text        NOT NULL,
  landmark     text        NOT NULL DEFAULT '',
  city         text        NOT NULL,
  state        text        NOT NULL,
  pincode      text        NOT NULL CHECK (pincode ~ '^[1-9][0-9]{5}$'),
  label        text        NOT NULL DEFAULT 'home' CHECK (label IN ('home', 'work')),
  is_default   boolean     NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX addresses_by_customer ON addresses (customer_id);
CREATE UNIQUE INDEX addresses_one_default ON addresses (customer_id) WHERE is_default;

-- Active customer login sessions (browser keeps random token in HttpOnly cookie; DB stores SHA-256 hash).
CREATE TABLE customer_sessions (
  id           bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id  bigint      NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
  token_hash   text        NOT NULL UNIQUE,
  expires_at   timestamptz NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX customer_sessions_by_customer ON customer_sessions (customer_id);
CREATE INDEX customer_sessions_by_expiry ON customer_sessions (expires_at);

-- Rate-limit log for OTP requests per phone/email and visitor IP.
CREATE TABLE otp_requests (
  id          bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  target      text        NOT NULL,
  ip          text        NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX otp_requests_by_target ON otp_requests (target, created_at);
CREATE INDEX otp_requests_by_ip ON otp_requests (ip, created_at);

-- Test-mode OTP codes (only used when OTP_TEST_MODE=true; Twilio stores codes otherwise).
CREATE TABLE otp_codes (
  id          bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  target      text        NOT NULL UNIQUE,
  code_hash   text        NOT NULL,
  attempts    integer     NOT NULL DEFAULT 0,
  expires_at  timestamptz NOT NULL
);

-- =============================================================================
-- 2. ADMIN STAFF & AUDIT LOG
-- =============================================================================

-- Owner and staff accounts for the admin panel.
CREATE TABLE admins (
  id             bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email          text        NOT NULL UNIQUE CHECK (email = lower(email)),
  name           text        NOT NULL,
  role           text        NOT NULL CHECK (role IN ('owner', 'staff')),
  password_hash  text        NOT NULL,
  active         boolean     NOT NULL DEFAULT true,
  last_login_at  timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now()
);

-- Active admin bearer-token sessions.
CREATE TABLE admin_sessions (
  id          bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admin_id    bigint      NOT NULL REFERENCES admins (id) ON DELETE CASCADE,
  token_hash  text        NOT NULL UNIQUE,
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_sessions_by_admin ON admin_sessions (admin_id);
CREATE INDEX admin_sessions_by_expiry ON admin_sessions (expires_at);

-- Audit log of every write action performed inside the admin panel.
CREATE TABLE activity_log (
  id          bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admin_id    bigint      REFERENCES admins (id) ON DELETE SET NULL,
  admin_name  text        NOT NULL DEFAULT '',
  action      text        NOT NULL,
  entity      text        NOT NULL,
  entity_id   text        NOT NULL DEFAULT '',
  detail      jsonb       NOT NULL DEFAULT '{}',
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX activity_log_by_admin ON activity_log (admin_id, id DESC);
CREATE INDEX activity_log_by_entity ON activity_log (entity, id DESC);

-- =============================================================================
-- 3. PRODUCTS & INVENTORY
-- =============================================================================

-- Storefront product catalogue and current warehouse stock.
CREATE TABLE products (
  id            bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug          text        NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  name          text        NOT NULL,
  short_name    text        NOT NULL DEFAULT '',
  category      text        NOT NULL,
  tag           text        NOT NULL DEFAULT '',
  price         integer     NOT NULL CHECK (price BETWEEN 1 AND 100000),
  size          text        NOT NULL DEFAULT '',
  description   text        NOT NULL DEFAULT '',
  ingredients   jsonb       NOT NULL DEFAULT '[]',
  directions    text        NOT NULL DEFAULT '',
  barcode       text        NOT NULL DEFAULT '',
  status        text        NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'hidden')),
  built_in      boolean     NOT NULL DEFAULT false,
  sort_order    integer     NOT NULL DEFAULT 100,
  track_stock   boolean     NOT NULL DEFAULT true,
  stock         integer     NOT NULL DEFAULT 0,
  low_stock_at  integer     NOT NULL DEFAULT 20 CHECK (low_stock_at >= 0),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- Uploaded product photos for admin-added products (one photo per product).
CREATE TABLE product_images (
  id            bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id    bigint      NOT NULL UNIQUE REFERENCES products (id) ON DELETE CASCADE,
  content_type  text        NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  data          bytea       NOT NULL,
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 4. ORDERS, PAYMENTS & STOCK MOVEMENTS
-- =============================================================================

-- Customer orders. Shipping details are snapshotted at checkout so history never mutates.
CREATE TABLE orders (
  id                 bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_ref          text        NOT NULL UNIQUE CHECK (order_ref ~ '^TL-[0-9]{6}-[2-9A-HJ-NP-Z]{8}$'),
  customer_id        bigint      REFERENCES customers (id) ON DELETE SET NULL,
  status             text        NOT NULL DEFAULT 'awaiting_payment'
                                 CHECK (status IN ('awaiting_payment', 'verifying', 'paid', 'rejected', 'cancelled')),
  delivery_step      text        CHECK (delivery_step IN ('packed', 'shipped', 'out_for_delivery', 'delivered')),
  ship_name          text        NOT NULL,
  ship_phone         text        NOT NULL,
  ship_email         text        NOT NULL,
  ship_address       text        NOT NULL,
  ship_city          text        NOT NULL,
  ship_state         text        NOT NULL,
  ship_pincode       text        NOT NULL,
  subtotal           integer     NOT NULL CHECK (subtotal >= 0),
  shipping           integer     NOT NULL CHECK (shipping >= 0),
  total              integer     NOT NULL CHECK (total = subtotal + shipping),
  currency           text        NOT NULL DEFAULT 'INR',
  upi_id             text,
  razorpay_order_id  text        UNIQUE,
  utr                text,
  utr_submitted_at   timestamptz,
  rejected_reason    text,
  reviewed_at        timestamptz,
  paid_at            timestamptz,
  courier            text,
  tracking_no        text,
  cancelled_at       timestamptz,
  cancel_reason      text,
  refunded_at        timestamptz,
  refund_note        text,
  stock_taken        boolean     NOT NULL DEFAULT false,
  created_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX orders_by_customer ON orders (customer_id, created_at DESC);
CREATE INDEX orders_by_status ON orders (status, created_at DESC);
CREATE INDEX orders_by_date ON orders (created_at DESC);
CREATE UNIQUE INDEX orders_one_order_per_utr ON orders (utr) WHERE status IN ('verifying', 'paid');

-- Products included in each order (snapshotted name & unit price at purchase time).
CREATE TABLE order_items (
  id            bigint   GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id      bigint   NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  product_id    bigint   NOT NULL REFERENCES products (id) ON DELETE RESTRICT,
  product_name  text     NOT NULL,
  unit_price    integer  NOT NULL CHECK (unit_price >= 0),
  qty           integer  NOT NULL CHECK (qty BETWEEN 1 AND 99),
  UNIQUE (order_id, product_id)
);
CREATE INDEX order_items_by_order ON order_items (order_id);
CREATE INDEX order_items_by_product ON order_items (product_id);

-- Captured Razorpay payments linked to an order.
CREATE TABLE payments (
  id                   bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id             bigint      NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  razorpay_payment_id  text        NOT NULL UNIQUE,
  method               text        NOT NULL,
  vpa                  text,
  rrn                  text,
  amount               integer     NOT NULL,
  source               text        NOT NULL CHECK (source IN ('checkout', 'webhook', 'check')),
  created_at           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payments_by_order ON payments (order_id, created_at);

-- Chronological timeline of events on an order.
CREATE TABLE order_events (
  id          bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id    bigint      NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  admin_id    bigint      REFERENCES admins (id) ON DELETE SET NULL,
  type        text        NOT NULL,
  detail      jsonb       NOT NULL DEFAULT '{}',
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_events_by_order ON order_events (order_id, id);

-- Full stock change ledger linking product, order (when sale/cancel), and admin (when manual).
CREATE TABLE stock_movements (
  id           bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id   bigint      NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  order_id     bigint      REFERENCES orders (id) ON DELETE SET NULL,
  admin_id     bigint      REFERENCES admins (id) ON DELETE SET NULL,
  change       integer     NOT NULL,
  stock_after  integer     NOT NULL,
  reason       text        NOT NULL CHECK (reason IN ('count', 'restock', 'adjust', 'sale', 'cancel')),
  note         text        NOT NULL DEFAULT '',
  by_name      text        NOT NULL DEFAULT '',
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX stock_movements_by_product ON stock_movements (product_id, id DESC);
CREATE INDEX stock_movements_by_order ON stock_movements (order_id) WHERE order_id IS NOT NULL;

-- =============================================================================
-- 5. ENQUIRIES & COMPLIANCE CERTIFICATES
-- =============================================================================

-- Messages submitted via the website contact form.
CREATE TABLE enquiries (
  id          bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admin_id    bigint      REFERENCES admins (id) ON DELETE SET NULL,
  name        text        NOT NULL,
  email       text        NOT NULL,
  topic       text        NOT NULL DEFAULT '',
  message     text        NOT NULL DEFAULT '',
  status      text        NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'handled', 'spam')),
  handled_by  text        NOT NULL DEFAULT '',
  handled_at  timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX enquiries_by_status ON enquiries (status, created_at DESC);

-- Business licences and lab certificates held by TranzLife.
CREATE TABLE certificates (
  id              bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name            text        NOT NULL,
  kind            text        NOT NULL DEFAULT 'licence'
                              CHECK (kind IN ('licence', 'certificate', 'registration', 'report', 'other')),
  number          text        NOT NULL DEFAULT '',
  issuer          text        NOT NULL DEFAULT '',
  issued_on       date,
  expires_on      date,
  notes           text        NOT NULL DEFAULT '',
  doc_name        text,
  doc_type        text        CHECK (doc_type IN ('application/pdf', 'image/jpeg', 'image/png')),
  doc_data        bytea,
  doc_updated_at  timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX certificates_by_expiry ON certificates (expires_on);

-- Links each certificate/licence to the specific products it covers (empty = company-wide).
CREATE TABLE certificate_products (
  certificate_id  bigint NOT NULL REFERENCES certificates (id) ON DELETE CASCADE,
  product_id      bigint NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  PRIMARY KEY (certificate_id, product_id)
);
CREATE INDEX certificate_products_by_product ON certificate_products (product_id);
