-- Recipe version history: store up to 10 snapshots per recipe
-- Run this in your Supabase SQL editor or via supabase db push

CREATE TABLE IF NOT EXISTS recipe_versions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipe_id   UUID NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  snapshot    JSONB NOT NULL,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- Index for fast per-recipe queries
CREATE INDEX IF NOT EXISTS recipe_versions_recipe_id_created_at
  ON recipe_versions (recipe_id, created_at DESC);

ALTER TABLE recipe_versions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own recipe versions"
  ON recipe_versions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM recipes
      WHERE recipes.id = recipe_versions.recipe_id
        AND recipes.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert own recipe versions"
  ON recipe_versions FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM recipes
      WHERE recipes.id = recipe_versions.recipe_id
        AND recipes.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can delete own recipe versions"
  ON recipe_versions FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM recipes
      WHERE recipes.id = recipe_versions.recipe_id
        AND recipes.user_id = auth.uid()
    )
  );
