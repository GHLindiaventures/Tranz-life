-- Version 4: order-level delivery feedback.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS order_rating integer CHECK (order_rating BETWEEN 1 AND 5);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS order_review text NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS order_reviewed_at timestamptz;
