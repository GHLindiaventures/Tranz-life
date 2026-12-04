-- Version 7: unpaid checkouts expire. An order still waiting for payment 30 minutes after it was made (or replaced by a
-- newer checkout of the same customer) is cancelled with expired_at set. An expired order that was never paid is an
-- abandoned checkout: it holds no stock, and My Orders and notifications leave it out.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS expired_at timestamptz;

CREATE INDEX IF NOT EXISTS orders_awaiting_payment_idx ON orders (created_at) WHERE status = 'awaiting_payment';
