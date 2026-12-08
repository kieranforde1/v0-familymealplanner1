-- Ocado basket: products seen on Ocado, which products suit which ingredient,
-- and the baskets built from a week's plan.

-- A product on Ocado. Prices are in pence.
CREATE TABLE IF NOT EXISTS ocado_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku TEXT UNIQUE,                       -- Ocado's product id, when known
  name TEXT NOT NULL,
  url TEXT,
  pack_qty NUMERIC NOT NULL CHECK (pack_qty > 0),
  pack_unit TEXT NOT NULL CHECK (pack_unit IN ('g', 'ml', 'each')),
  price_pence INTEGER NOT NULL CHECK (price_pence > 0),
  multibuy_count INTEGER,                -- "3 for £5": 3
  multibuy_price_pence INTEGER,          -- "3 for £5": 500
  available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Which products can be bought for an ingredient. ingredient_key is the
-- canonical ingredient name (lib/shopping/aggregate.ts ingredientKey).
CREATE TABLE IF NOT EXISTS ingredient_product_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ingredient_key TEXT NOT NULL,
  product_id UUID NOT NULL REFERENCES ocado_products(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'allowed' CHECK (status IN ('preferred', 'allowed', 'blocked')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE (ingredient_key, product_id)
);

-- A basket worked out from a shopping list.
CREATE TABLE IF NOT EXISTS basket_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shopping_list_id UUID REFERENCES shopping_lists(id) ON DELETE SET NULL,
  items JSONB NOT NULL DEFAULT '[]',
  total_pence INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'pushed')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Small key/value store for settings, e.g. the basket selection rules.
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ingredient_product_links_key ON ingredient_product_links(ingredient_key);
CREATE INDEX IF NOT EXISTS idx_basket_runs_created_at ON basket_runs(created_at DESC);

-- New tables need these to be reachable through the Data API (see CLAUDE.md).
ALTER TABLE ocado_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE ingredient_product_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE basket_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_settings ENABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE ocado_products TO service_role;
GRANT ALL ON TABLE ingredient_product_links TO service_role;
GRANT ALL ON TABLE basket_runs TO service_role;
GRANT ALL ON TABLE app_settings TO service_role;
