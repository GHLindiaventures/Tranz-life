-- Version 5: verified product reviews from customers whose orders have been delivered.
CREATE TABLE product_reviews (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  order_ref    text        NOT NULL,
  product_id   text        NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  customer_id  uuid        NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
  rating       integer     NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title        text        NOT NULL DEFAULT '',
  comment      text        NOT NULL DEFAULT '',
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_ref, product_id),
  FOREIGN KEY (order_ref, product_id) REFERENCES order_items (order_ref, product_id) ON DELETE CASCADE
);
CREATE INDEX product_reviews_by_product ON product_reviews (product_id, updated_at DESC);
