-- Version 10: failed delivery (Shipping & Delivery Policy, section 10). When the courier cannot deliver and returns the
-- parcel, the admin marks the order "returned": the customer is told, and the team then either ships it again (back to
-- "shipped" with the new tracking number) or cancels it, which refunds a paid order.
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_delivery_step_check;
ALTER TABLE orders ADD CONSTRAINT orders_delivery_step_check
  CHECK (delivery_step IN ('packed', 'shipped', 'out_for_delivery', 'delivered', 'returned'));

-- why the last delivery failed and when (kept after a re-shipment, for the record; the full history is in order_events)
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_failed_reason text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_failed_at timestamptz;
