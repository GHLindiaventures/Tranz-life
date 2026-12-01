-- Version 6: enforces one verified review per customer per product, and adds order-level delivery feedback.
DELETE FROM product_reviews a USING product_reviews b
WHERE a.id < b.id AND a.customer_id = b.customer_id AND a.product_id = b.product_id;

ALTER TABLE product_reviews ADD CONSTRAINT product_reviews_one_per_customer UNIQUE (customer_id, product_id);

ALTER TABLE orders ADD COLUMN order_rating integer CHECK (order_rating BETWEEN 1 AND 5);
ALTER TABLE orders ADD COLUMN order_review text NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN order_reviewed_at timestamptz;

