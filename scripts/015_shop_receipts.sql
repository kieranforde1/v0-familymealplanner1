-- Shopping bought in a shop, read from a photo of the till receipt.
-- These live alongside Ocado orders so stock and spending count them too.
ALTER TABLE ocado_orders ADD COLUMN IF NOT EXISTS store TEXT NOT NULL DEFAULT 'Ocado';

ALTER TABLE ocado_orders DROP CONSTRAINT IF EXISTS ocado_orders_source_check;
ALTER TABLE ocado_orders ADD CONSTRAINT ocado_orders_source_check
  CHECK (source IN ('confirmation', 'delivery', 'account', 'receipt', 'shop'));

-- One Ocado delivery per day still; any number of shop trips
ALTER TABLE ocado_orders DROP CONSTRAINT IF EXISTS ocado_orders_delivery_date_key;
CREATE UNIQUE INDEX IF NOT EXISTS ocado_orders_ocado_delivery_date_key ON ocado_orders (delivery_date) WHERE store = 'Ocado';
CREATE INDEX IF NOT EXISTS ocado_orders_delivery_date_idx ON ocado_orders (delivery_date);
