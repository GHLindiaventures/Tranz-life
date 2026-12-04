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
