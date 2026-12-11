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
