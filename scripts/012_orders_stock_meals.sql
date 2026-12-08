-- Ocado orders read from emails, what each product is, stock in the house,
-- and meal slots (breakfast, lunch, dinner, dessert, snack).

-- One Ocado delivery. Emails are matched to an order by delivery date, because
-- confirmation emails and delivery emails use different order numbers.
CREATE TABLE IF NOT EXISTS ocado_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_date DATE NOT NULL UNIQUE,
  order_no TEXT,                          -- From the delivery-day email and receipt
  confirmation_ref TEXT UNIQUE,           -- "Order reference" in confirmation emails (stays the same if the slot moves)
  slot TEXT,                              -- e.g. "9:00am - 10:00am"
  -- Where the lines came from: the latest confirmation, or the delivery-day email (what was picked)
  source TEXT NOT NULL DEFAULT 'confirmation' CHECK (source IN ('confirmation', 'delivery')),
  status TEXT NOT NULL DEFAULT 'ordered' CHECK (status IN ('ordered', 'delivered', 'cancelled')),
  subtotal_pence INTEGER,
  savings_pence INTEGER,
  total_pence INTEGER,                    -- Before doorstep returns
  final_total_pence INTEGER,              -- From the receipt, after returns
  lines_email_at TIMESTAMP WITH TIME ZONE, -- When the email the lines came from was sent
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Products in an order. price_pence is the line total paid.
CREATE TABLE IF NOT EXISTS ocado_order_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES ocado_orders(id) ON DELETE CASCADE,
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  price_pence INTEGER NOT NULL DEFAULT 0,
  substitute BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ocado_order_lines_order_idx ON ocado_order_lines(order_id);
CREATE INDEX IF NOT EXISTS ocado_order_lines_product_idx ON ocado_order_lines(product_name);

-- Items handed back or unavailable at the door, from the receipt
CREATE TABLE IF NOT EXISTS ocado_order_returns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES ocado_orders(id) ON DELETE CASCADE,
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_pence INTEGER NOT NULL DEFAULT 0,
  UNIQUE (order_id, product_name)
);

-- Every email received, so the same one is never applied twice. The body is not stored.
CREATE TABLE IF NOT EXISTS ocado_emails (
  message_id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,                     -- confirmation, changes, delivery, receipt, other
  sent_at TIMESTAMP WITH TIME ZONE NOT NULL,
  delivery_date DATE,
  status TEXT NOT NULL CHECK (status IN ('applied', 'ignored', 'failed')),
  error TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- What a product is, worked out once per product name (by Claude, or corrected by hand)
CREATE TABLE IF NOT EXISTS product_profiles (
  product_name TEXT PRIMARY KEY,
  ingredient_key TEXT,                    -- Recipe ingredient it is, if any (e.g. "chicken breast")
  category TEXT NOT NULL,                 -- Spending category, e.g. "meat & fish", "baby", "household"
  storage TEXT NOT NULL CHECK (storage IN ('fridge', 'freezer', 'cupboard', 'fruit bowl', 'none')),
  life_days INTEGER,                      -- Typical days from delivery to use-by; null when it keeps for ages
  pack_qty NUMERIC,
  pack_unit TEXT CHECK (pack_unit IN ('g', 'ml', 'each')),
  brand TEXT,
  own_label BOOLEAN NOT NULL DEFAULT FALSE, -- Ocado's own range
  source TEXT NOT NULL DEFAULT 'claude' CHECK (source IN ('claude', 'user')),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Food in the house, from delivered orders
CREATE TABLE IF NOT EXISTS stock_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES ocado_orders(id) ON DELETE CASCADE,
  product_name TEXT NOT NULL,
  ingredient_key TEXT,
  quantity NUMERIC NOT NULL DEFAULT 1,    -- Packs left
  arrived_on DATE NOT NULL,
  use_by DATE,
  storage TEXT NOT NULL DEFAULT 'cupboard',
  frozen BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'in_stock' CHECK (status IN ('in_stock', 'used', 'binned', 'replaced')),
  edited BOOLEAN NOT NULL DEFAULT FALSE,  -- Changed by hand, so later emails leave it alone
  finished_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE (order_id, product_name)
);
CREATE INDEX IF NOT EXISTS stock_items_status_idx ON stock_items(status);

-- Meal slots
ALTER TABLE recipes ADD COLUMN IF NOT EXISTS meal_types TEXT[] NOT NULL DEFAULT '{dinner}';
ALTER TABLE shopping_list_recipes ADD COLUMN IF NOT EXISTS meal_slot TEXT NOT NULL DEFAULT 'dinner';
ALTER TABLE shopping_list_recipes ADD COLUMN IF NOT EXISTS times INTEGER NOT NULL DEFAULT 1 CHECK (times BETWEEN 1 AND 21);
ALTER TABLE shopping_list_recipes ADD COLUMN IF NOT EXISTS cooked_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE ocado_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE ocado_order_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE ocado_order_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE ocado_emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_items ENABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE ocado_orders TO service_role;
GRANT ALL ON TABLE ocado_order_lines TO service_role;
GRANT ALL ON TABLE ocado_order_returns TO service_role;
GRANT ALL ON TABLE ocado_emails TO service_role;
GRANT ALL ON TABLE product_profiles TO service_role;
GRANT ALL ON TABLE stock_items TO service_role;
