-- Past orders pasted from the Ocado account, meals in the freezer, and
-- planning a meal that comes out of the freezer.

-- Orders read from the Ocado account's order history (what was charged)
ALTER TABLE ocado_orders DROP CONSTRAINT IF EXISTS ocado_orders_source_check;
ALTER TABLE ocado_orders ADD CONSTRAINT ocado_orders_source_check
  CHECK (source IN ('confirmation', 'delivery', 'account'));

-- When it went in the freezer (bought frozen: the delivery date), and the recipe
-- for a cooked meal frozen in portions (quantity = portions left)
ALTER TABLE stock_items ADD COLUMN IF NOT EXISTS frozen_on DATE;
ALTER TABLE stock_items ADD COLUMN IF NOT EXISTS recipe_id UUID REFERENCES recipes(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS stock_items_recipe_idx ON stock_items(recipe_id);

-- A planned meal eaten from the freezer: nothing to buy, and eating it takes portions out of the freezer
ALTER TABLE shopping_list_recipes ADD COLUMN IF NOT EXISTS from_freezer BOOLEAN NOT NULL DEFAULT FALSE;
