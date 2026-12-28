-- Cash on delivery. A COD order is confirmed without a payment (status 'cod': its stock is taken, and it ships like a paid
-- one); the courier collects its total on delivery, and it becomes 'paid' when it is delivered. orders.cod stays true
-- after that, so the order always says how it was paid. Its delivery charge is the courier's COD rate (shipping.rates.js).
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE orders ADD CONSTRAINT orders_status_check
  CHECK (status IN ('awaiting_payment', 'verifying', 'paid', 'rejected', 'cancelled', 'cod'));
ALTER TABLE orders ADD COLUMN IF NOT EXISTS cod boolean NOT NULL DEFAULT false;
