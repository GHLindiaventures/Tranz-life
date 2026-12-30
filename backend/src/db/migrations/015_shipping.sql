-- Version 15: shipping through Shiprocket (modules/shipping). A paid order is booked with Shiprocket, which picks a
-- courier, gives the AWB (tracking number) and a label to print, and books the pickup; its webhook then moves the order
-- along (shipped, out for delivery, delivered, or returned to us). The manual "Ship…" form keeps working beside it.

-- the packed weight of one unit, for the courier's rate (grams). 250 g until the team sets the real weight.
ALTER TABLE products ADD COLUMN IF NOT EXISTS weight_g integer NOT NULL DEFAULT 250 CHECK (weight_g BETWEEN 1 AND 50000);

-- the Shiprocket order and shipment behind a TranzLife order, its label, and the last booking problem (shown on the admin page)
ALTER TABLE orders ADD COLUMN IF NOT EXISTS shiprocket_order_id text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS shiprocket_shipment_id text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipping_label_url text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipment_error text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipment_tried_at timestamptz;
CREATE INDEX IF NOT EXISTS orders_by_tracking_no ON orders (tracking_no) WHERE tracking_no IS NOT NULL;
