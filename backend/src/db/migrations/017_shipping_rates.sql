-- Version 17: the delivery charge from the customer's PIN code (modules/shipping/shipping.rates.js). The checkout packs
-- the order into the smallest box that holds all its units, weighs it (products.weight_g), and asks Shiprocket what
-- each courier charges from our pickup PIN code to the customer's. The cheapest courier's rate is the delivery charge
-- (free from ₹999), and that courier is the one booked later, so what the customer paid matches what we pay.

-- the boxes we pack in, smallest first by how many units each holds. Placeholder sizes until the team measures theirs
-- (the admin's Shipments page edits them).
CREATE TABLE IF NOT EXISTS shipping_boxes (
  id          serial      PRIMARY KEY,
  name        text        NOT NULL UNIQUE,
  length_cm   integer     NOT NULL CHECK (length_cm BETWEEN 1 AND 200),
  breadth_cm  integer     NOT NULL CHECK (breadth_cm BETWEEN 1 AND 200),
  height_cm   integer     NOT NULL CHECK (height_cm BETWEEN 1 AND 200),
  max_units   integer     NOT NULL CHECK (max_units BETWEEN 1 AND 1000),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
INSERT INTO shipping_boxes (name, length_cm, breadth_cm, height_cm, max_units) VALUES
  ('Small', 15, 10, 8, 1),
  ('Medium', 20, 15, 10, 3),
  ('Large', 30, 20, 15, 6)
ON CONFLICT (name) DO NOTHING;

-- the parcel an order was priced with: { box, length, breadth, height, weightG, courierId, courier, etd, days, rate }
-- (null for orders placed before this, or while Shiprocket is not set up)
ALTER TABLE orders ADD COLUMN IF NOT EXISTS parcel jsonb;
