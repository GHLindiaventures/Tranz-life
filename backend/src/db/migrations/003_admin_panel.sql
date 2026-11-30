-- Version 3: the admin panel. Staff accounts with roles, the product catalogue and its stock in the database, and
-- orders that can be shipped with a tracking number, cancelled and refunded.

-- ---------- staff accounts ----------
-- Everyone who uses the admin panel has their own login. An owner can do everything (products, prices, refunds,
-- exports, staff); staff handle orders and stock. Passwords are stored as scrypt hashes (modules/admin/passwords.js).
CREATE TABLE admins (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  email          text        NOT NULL UNIQUE CHECK (email = lower(email)),   -- what they sign in with
  name           text        NOT NULL,                                       -- shown in order and stock history
  role           text        NOT NULL CHECK (role IN ('owner', 'staff')),
  password_hash  text        NOT NULL,
  active         boolean     NOT NULL DEFAULT true,                          -- false: cannot sign in any more
  created_at     timestamptz NOT NULL DEFAULT now(),
  last_login_at  timestamptz
);

-- An admin session now belongs to one staff account. Sessions from the old shared password end here.
DELETE FROM sessions WHERE kind = 'admin';
ALTER TABLE sessions ADD COLUMN admin_id uuid REFERENCES admins (id) ON DELETE CASCADE;
ALTER TABLE sessions ADD CONSTRAINT sessions_admin_account CHECK ((kind = 'admin') = (admin_id IS NOT NULL));

-- ---------- products ----------
-- The catalogue the shop sells from. The six products with 3D scenes on the website are added when the server starts
-- (built_in = true, from src/data/products.js); their text and pictures belong to the website, so the admin panel
-- changes only their price, visibility and stock. Products added on the admin panel show on the website with a photo.
-- A product is never deleted once it has been ordered: "hidden" takes it off the website and keeps its history.
CREATE TABLE products (
  id            text        PRIMARY KEY CHECK (id ~ '^[a-z0-9][a-z0-9-]{1,39}$'),   -- the website's product id
  name          text        NOT NULL,
  short_name    text        NOT NULL DEFAULT '',
  category      text        NOT NULL,                      -- the shop's filters: gummies, rollon, inhaler, liquid, other
  tag           text        NOT NULL DEFAULT '',
  price         integer     NOT NULL CHECK (price BETWEEN 1 AND 100000),               -- whole rupees
  size          text        NOT NULL DEFAULT '',
  description   text        NOT NULL DEFAULT '',
  ingredients   jsonb       NOT NULL DEFAULT '[]',
  directions    text        NOT NULL DEFAULT '',
  barcode       text        NOT NULL DEFAULT '',
  status        text        NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'hidden')),
  built_in      boolean     NOT NULL DEFAULT false,
  sort_order    integer     NOT NULL DEFAULT 100,
  -- stock: units in the warehouse that are not sold yet. It can fall below 0 when a payment arrives for the last
  -- units after their hold ran out ("oversold"): a real payment is never turned away. track_stock = false means the
  -- stock is not counted yet and the product never sells out.
  track_stock   boolean     NOT NULL DEFAULT true,
  stock         integer     NOT NULL DEFAULT 0,
  low_stock_at  integer     NOT NULL DEFAULT 20 CHECK (low_stock_at >= 0),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- One photo per product, for products added on the admin panel (the built-in six use the website's own pictures).
CREATE TABLE product_images (
  product_id    text        PRIMARY KEY REFERENCES products (id) ON DELETE CASCADE,
  content_type  text        NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  data          bytea       NOT NULL,
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- Every change to a product's stock, newest last: count (the stock was counted), restock (a delivery came in), adjust
-- (damaged, returned, found), sale (an order was paid) and cancel (a paid order was cancelled, so its units came back).
CREATE TABLE stock_movements (
  id           bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id   text        NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  change       integer     NOT NULL,
  stock_after  integer     NOT NULL,
  reason       text        NOT NULL CHECK (reason IN ('count', 'restock', 'adjust', 'sale', 'cancel')),
  note         text        NOT NULL DEFAULT '',
  order_ref    text        REFERENCES orders (ref) ON DELETE SET NULL,
  by_name      text        NOT NULL DEFAULT '',        -- the admin who did it, or "Shop" for sales
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX stock_movements_by_product ON stock_movements (product_id, id DESC);
CREATE INDEX stock_movements_by_order ON stock_movements (order_ref) WHERE order_ref IS NOT NULL;
CREATE INDEX order_items_by_product ON order_items (product_id);

-- ---------- orders ----------
-- Orders can now be cancelled (before they ship). A cancelled order that was paid is refunded by hand (Razorpay
-- dashboard or bank) and the refund is recorded here. stock_taken: the order's units were taken off the stock when it
-- was paid (so they are taken once, and come back once if it is cancelled).
ALTER TABLE orders DROP CONSTRAINT orders_status_check;
ALTER TABLE orders ADD CONSTRAINT orders_status_check
  CHECK (status IN ('awaiting_payment', 'verifying', 'paid', 'rejected', 'cancelled'));
ALTER TABLE orders ADD COLUMN courier        text;
ALTER TABLE orders ADD COLUMN tracking_no    text;
ALTER TABLE orders ADD COLUMN cancelled_at   timestamptz;
ALTER TABLE orders ADD COLUMN cancel_reason  text;
ALTER TABLE orders ADD COLUMN refunded_at    timestamptz;
ALTER TABLE orders ADD COLUMN refund_note    text;
ALTER TABLE orders ADD COLUMN stock_taken    boolean NOT NULL DEFAULT false;
CREATE INDEX orders_by_date ON orders (created_at DESC);
