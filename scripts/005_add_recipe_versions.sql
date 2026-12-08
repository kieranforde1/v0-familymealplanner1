-- Migration: create recipe_versions table for version history
CREATE TABLE IF NOT EXISTS recipe_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipe_id UUID REFERENCES recipes(id) ON DELETE CASCADE NOT NULL,
  snapshot JSONB NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS recipe_versions_recipe_id_idx ON recipe_versions(recipe_id);
CREATE INDEX IF NOT EXISTS recipe_versions_created_at_idx ON recipe_versions(created_at DESC);

-- Without this, anyone with the public key could read and change saved versions.
ALTER TABLE recipe_versions ENABLE ROW LEVEL SECURITY;
