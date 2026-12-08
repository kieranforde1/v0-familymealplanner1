-- Portions per recipe in a shopping list, pantry quantities, shared "in cart"
-- ticks, and a clean-up of a few ingredient categories.

-- Portions wanted this week for a recipe in a list. NULL = the recipe's own servings.
ALTER TABLE shopping_list_recipes ADD COLUMN IF NOT EXISTS portions INTEGER CHECK (portions IS NULL OR portions > 0);

-- Items ticked off as in the cart, shared across devices (was per browser).
ALTER TABLE shopping_lists ADD COLUMN IF NOT EXISTS in_cart TEXT[] NOT NULL DEFAULT '{}';

-- How much of a pantry item is left. NULL = "we have it", amount unknown.
ALTER TABLE pantry_items ADD COLUMN IF NOT EXISTS qty NUMERIC CHECK (qty IS NULL OR qty >= 0);
ALTER TABLE pantry_items ADD COLUMN IF NOT EXISTS unit TEXT CHECK (unit IS NULL OR unit IN ('g', 'ml', 'each'));

-- Category clean-up. Keeps the old values so it can be undone:
--   UPDATE ingredients i SET category = b.category FROM ingredient_category_backup b WHERE b.id = i.id;
CREATE TABLE IF NOT EXISTS ingredient_category_backup (id UUID PRIMARY KEY, category TEXT NOT NULL);
ALTER TABLE ingredient_category_backup ENABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE ingredient_category_backup TO service_role;

WITH fixes(pattern, category) AS (
  VALUES
    ('%coconut milk%', 'cupboard'),
    ('%coconut cream%', 'cupboard'),
    ('chopped tomatoes%', 'cupboard'),
    ('tomato pur%', 'cupboard'),
    ('mayonnaise%', 'cupboard'),
    ('breadcrumbs%', 'cupboard'),
    ('kaffir lime leaves%', 'fruit & veg'),
    ('thyme sprig%', 'fruit & veg')
),
changed AS (
  SELECT i.id, i.category AS old_category, f.category AS new_category
  FROM ingredients i JOIN fixes f ON lower(trim(i.item)) LIKE f.pattern
  WHERE i.category <> f.category
),
saved AS (
  INSERT INTO ingredient_category_backup (id, category)
  SELECT id, old_category FROM changed
  ON CONFLICT (id) DO NOTHING
)
UPDATE ingredients i SET category = c.new_category FROM changed c WHERE c.id = i.id;
