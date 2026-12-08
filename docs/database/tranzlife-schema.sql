-- TranzLife Biosciences: database schema (PostgreSQL 14 or newer)

BEGIN;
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

-- =============================================================================
-- 002_customer_notifications.sql
-- =============================================================================
-- Version 2: stores the highest order_events id each customer has marked as read.
ALTER TABLE customers ADD COLUMN IF NOT EXISTS notifications_read_id bigint NOT NULL DEFAULT 0;

-- =============================================================================
-- 003_product_reviews.sql
-- =============================================================================
-- Version 3: verified product reviews (one per customer per product, linked to a delivered order item).
CREATE TABLE IF NOT EXISTS product_reviews (
  id           bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id     bigint      NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  product_id   bigint      NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  customer_id  bigint      NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
  rating       integer     NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title        text        NOT NULL DEFAULT '',
  comment      text        NOT NULL DEFAULT '',
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, product_id),
  UNIQUE (customer_id, product_id),
  FOREIGN KEY (order_id, product_id) REFERENCES order_items (order_id, product_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS product_reviews_by_product ON product_reviews (product_id, updated_at DESC);

-- =============================================================================
-- 004_order_feedback.sql
-- =============================================================================
-- Version 4: order-level delivery feedback.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS order_rating integer CHECK (order_rating BETWEEN 1 AND 5);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS order_review text NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS order_reviewed_at timestamptz;

-- =============================================================================
-- 005_returns.sql
-- =============================================================================
-- Version 5: post-delivery returns and replacements within 7 days of delivery.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivered_at timestamptz;

UPDATE orders o
SET delivered_at = e.at
FROM (
  SELECT order_id, min(created_at) AS at
  FROM order_events
  WHERE type = 'delivered'
  GROUP BY order_id
) e
WHERE o.id = e.order_id
  AND o.delivered_at IS NULL
  AND o.delivery_step = 'delivered';

ALTER TABLE stock_movements DROP CONSTRAINT IF EXISTS stock_movements_reason_check;
ALTER TABLE stock_movements ADD CONSTRAINT stock_movements_reason_check
  CHECK (reason IN ('count', 'restock', 'adjust', 'sale', 'cancel', 'return', 'replacement'));

CREATE TABLE IF NOT EXISTS return_requests (
  id            bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  req_ref       text        NOT NULL UNIQUE,
  order_id      bigint      NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  customer_id   bigint      NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
  type          text        NOT NULL CHECK (type IN ('return', 'replacement')),
  status        text        NOT NULL DEFAULT 'requested'
                            CHECK (status IN ('requested', 'approved', 'rejected', 'shipped', 'completed')),
  reason        text        NOT NULL,
  customer_note text        NOT NULL DEFAULT '',
  admin_note    text        NOT NULL DEFAULT '',
  refund_amount integer     NOT NULL DEFAULT 0 CHECK (refund_amount >= 0),
  restore_stock boolean     NOT NULL DEFAULT true,
  stock_updated boolean     NOT NULL DEFAULT false,
  courier       text        NOT NULL DEFAULT '',
  tracking_no   text        NOT NULL DEFAULT '',
  refund_ref    text        NOT NULL DEFAULT '',
  decided_by    text        NOT NULL DEFAULT '',
  decided_at    timestamptz,
  shipped_at    timestamptz,
  completed_at  timestamptz,
  refunded_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS return_requests_by_order ON return_requests (order_id, created_at DESC);
CREATE INDEX IF NOT EXISTS return_requests_by_customer ON return_requests (customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS return_requests_by_status ON return_requests (status, created_at DESC);

CREATE TABLE IF NOT EXISTS return_items (
  request_id  bigint  NOT NULL REFERENCES return_requests (id) ON DELETE CASCADE,
  product_id  bigint  NOT NULL REFERENCES products (id) ON DELETE RESTRICT,
  name        text    NOT NULL,
  price       integer NOT NULL,
  qty         integer NOT NULL CHECK (qty > 0),
  PRIMARY KEY (request_id, product_id)
);

-- =============================================================================
-- 006_order_support.sql
-- =============================================================================
-- Version 6: dedicated Flipkart-style order support tickets, separate from general website enquiries.
CREATE TABLE IF NOT EXISTS order_support (
  id               bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ticket_ref       text        NOT NULL UNIQUE,
  order_id         bigint      NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  customer_id      bigint      NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
  topic            text        NOT NULL,
  status           text        NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'replied', 'resolved')),
  customer_message text        NOT NULL,
  admin_reply      text        NOT NULL DEFAULT '',
  replied_by       text        NOT NULL DEFAULT '',
  replied_at       timestamptz,
  resolved_at      timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS order_support_by_order ON order_support (order_id, created_at DESC);
CREATE INDEX IF NOT EXISTS order_support_by_customer ON order_support (customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS order_support_by_status ON order_support (status, created_at DESC);

-- =============================================================================
-- 007_order_expiry.sql
-- =============================================================================
-- Version 7: unpaid checkouts expire. An order still waiting for payment 30 minutes after it was made (or replaced by a
-- newer checkout of the same customer) is cancelled with expired_at set. An expired order that was never paid is an
-- abandoned checkout: it holds no stock, and My Orders and notifications leave it out.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS expired_at timestamptz;

CREATE INDEX IF NOT EXISTS orders_awaiting_payment_idx ON orders (created_at) WHERE status = 'awaiting_payment';

-- =============================================================================
-- 008_return_cancel.sql
-- =============================================================================
-- Version 8: allow customers to cancel a pending or approved return / replacement request before pickup or shipment.
ALTER TABLE return_requests DROP CONSTRAINT IF EXISTS return_requests_status_check;
ALTER TABLE return_requests ADD CONSTRAINT return_requests_status_check
  CHECK (status IN ('requested', 'approved', 'rejected', 'shipped', 'completed', 'cancelled'));

-- =============================================================================
-- 009_email_verification.sql
-- =============================================================================
-- Version 9: a customer's contact email is verified with a 6-digit code sent to it before it is saved.
-- email_verified_at: when the address in `email` was last proven (null: not verified). Customers who log in with their
-- email address proved it at login, so their address counts as verified from the start.
ALTER TABLE customers ADD COLUMN email_verified_at timestamptz;
UPDATE customers SET email_verified_at = created_at WHERE login_email IS NOT NULL AND email = login_email;

-- =============================================================================
-- 009_stories.sql
-- =============================================================================
-- Version 9: stories (the website's blog, stories.html), managed on the admin panel's Stories page.
-- Every story lives here; the website has none of its own. body is the article in plain text (the format is described
-- in frontend/src/utils/story-text.js). The cover photo is an uploaded one (story_images) or, for the stories the
-- website started with, a photo in the website's public/assets folder (cover_url). Photos inside an article that were
-- uploaded on the admin panel are in story_photos. This creates the tables only: stories are added on the admin panel
-- (a new database starts with none).
CREATE TABLE IF NOT EXISTS stories (
  id            bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug          text        NOT NULL UNIQUE,
  title         text        NOT NULL,
  category      text        NOT NULL,
  excerpt       text        NOT NULL DEFAULT '',
  body          text        NOT NULL DEFAULT '',
  minutes       integer     NOT NULL DEFAULT 4 CHECK (minutes BETWEEN 1 AND 120),
  published_on  date        NOT NULL DEFAULT current_date,
  status        text        NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'hidden')),
  product_slug  text,
  cover_url     text        NOT NULL DEFAULT '',
  cover_alt     text        NOT NULL DEFAULT '',
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS story_images (
  story_id      bigint      PRIMARY KEY REFERENCES stories (id) ON DELETE CASCADE,
  content_type  text        NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  data          bytea       NOT NULL,
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS story_photos (
  id            bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  story_id      bigint      NOT NULL REFERENCES stories (id) ON DELETE CASCADE,
  content_type  text        NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  data          bytea       NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS story_photos_story ON story_photos (story_id);

-- =============================================================================
-- 010_delivery_failed.sql
-- =============================================================================
-- Version 10: failed delivery (Shipping & Delivery Policy, section 10). When the courier cannot deliver and returns the
-- parcel, the admin marks the order "returned": the customer is told, and the team then either ships it again (back to
-- "shipped" with the new tracking number) or cancels it, which refunds a paid order.
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_delivery_step_check;
ALTER TABLE orders ADD CONSTRAINT orders_delivery_step_check
  CHECK (delivery_step IN ('packed', 'shipped', 'out_for_delivery', 'delivered', 'returned'));

-- why the last delivery failed and when (kept after a re-shipment, for the record; the full history is in order_events)
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_failed_reason text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_failed_at timestamptz;

-- =============================================================================
-- Record the steps above as done, so the backend does not run them again
-- =============================================================================
CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
INSERT INTO schema_migrations (name) VALUES
  ('001_init.sql'),
  ('002_customer_notifications.sql'),
  ('003_product_reviews.sql'),
  ('004_order_feedback.sql'),
  ('005_returns.sql'),
  ('006_order_support.sql'),
  ('007_order_expiry.sql'),
  ('008_return_cancel.sql'),
  ('009_email_verification.sql'),
  ('009_stories.sql'),
  ('010_delivery_failed.sql')
ON CONFLICT (name) DO NOTHING;

COMMIT;
