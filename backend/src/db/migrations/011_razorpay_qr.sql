-- Version 11: Razorpay QR codes. On a computer the checkout shows a Razorpay UPI QR code made for the order: single use,
-- for exactly its amount, closing by itself after 10 minutes. A payment to a QR code carries no Razorpay order id, so the
-- order keeps the id of its latest QR code to match the payment (the QR code also carries the order number in its notes).
ALTER TABLE orders ADD COLUMN IF NOT EXISTS razorpay_qr_id text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS razorpay_qr_image text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS razorpay_qr_until timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS orders_by_razorpay_qr ON orders (razorpay_qr_id) WHERE razorpay_qr_id IS NOT NULL;
