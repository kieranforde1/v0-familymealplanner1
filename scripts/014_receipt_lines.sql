-- Ocado receipts say where each item is kept (Fridge, Cupboard, Freezer) and its use-by day.
-- Orders read from a receipt have source 'receipt': what was delivered and charged.
ALTER TABLE ocado_order_lines ADD COLUMN IF NOT EXISTS use_by DATE;
ALTER TABLE ocado_order_lines ADD COLUMN IF NOT EXISTS storage TEXT CHECK (storage IN ('fridge', 'cupboard', 'freezer'));
ALTER TABLE ocado_orders DROP CONSTRAINT IF EXISTS ocado_orders_source_check;
ALTER TABLE ocado_orders ADD CONSTRAINT ocado_orders_source_check
  CHECK (source IN ('confirmation', 'delivery', 'account', 'receipt'));
