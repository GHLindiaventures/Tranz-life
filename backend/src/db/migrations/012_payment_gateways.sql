-- Version 12: two payment gateways (Razorpay and Cashfree) behind one checkout. The customer only ever sees "UPI" and
-- "Card": the server picks whichever gateway is working, and a payment through either one confirms the order.

-- A payment's id is the gateway's own (Razorpay pay_…, Cashfree's cf_payment_id), so the column gets a neutral name,
-- and each payment records which gateway took it ('test': the default test card, no money moved).
ALTER TABLE payments RENAME COLUMN razorpay_payment_id TO gateway_payment_id;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS gateway text NOT NULL DEFAULT 'razorpay';
UPDATE payments SET gateway = 'test' WHERE gateway_payment_id LIKE 'pay_TEST%';

-- The Cashfree order behind a TranzLife order (made the first time the order is paid through Cashfree) and the
-- session id Cashfree gave it (it starts each payment attempt: a QR code or a UPI app link).
ALTER TABLE orders ADD COLUMN IF NOT EXISTS cashfree_order_id text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS cashfree_session_id text;
CREATE UNIQUE INDEX IF NOT EXISTS orders_by_cashfree_order ON orders (cashfree_order_id) WHERE cashfree_order_id IS NOT NULL;

-- Every UPI QR code shown for an order, whichever gateway made it. The newest one that has not expired is the one on
-- the checkout page; older ones are kept so a payment to one of them is still matched to its order.
CREATE TABLE IF NOT EXISTS payment_qrs (
  id           bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id     bigint      NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  gateway      text        NOT NULL CHECK (gateway IN ('razorpay', 'cashfree')),
  gateway_ref  text        NOT NULL,   -- Razorpay: the QR code's id (qr_…); Cashfree: the payment attempt (cf_payment_id)
  upi          text,                   -- the upi://pay link inside the QR code, when the gateway gives it (the page draws it)
  image        text,                   -- otherwise the gateway's picture of the QR code (a URL or a data: URI)
  framed       boolean     NOT NULL DEFAULT false,  -- the picture is a tall card around the QR code: the page shows its middle
  expires_at   timestamptz NOT NULL,
  closed_at    timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (gateway, gateway_ref)
);
CREATE INDEX IF NOT EXISTS payment_qrs_by_order ON payment_qrs (order_id, created_at DESC);

-- the Razorpay QR codes made so far (version 11 kept only the latest one on the order) move to the new table
INSERT INTO payment_qrs (order_id, gateway, gateway_ref, image, framed, expires_at)
  SELECT id, 'razorpay', razorpay_qr_id, razorpay_qr_image, true, razorpay_qr_until FROM orders
  WHERE razorpay_qr_id IS NOT NULL AND razorpay_qr_until IS NOT NULL
  ON CONFLICT (gateway, gateway_ref) DO NOTHING;
DROP INDEX IF EXISTS orders_by_razorpay_qr;
ALTER TABLE orders DROP COLUMN IF EXISTS razorpay_qr_id;
ALTER TABLE orders DROP COLUMN IF EXISTS razorpay_qr_image;
ALTER TABLE orders DROP COLUMN IF EXISTS razorpay_qr_until;
