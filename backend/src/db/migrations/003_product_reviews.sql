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
