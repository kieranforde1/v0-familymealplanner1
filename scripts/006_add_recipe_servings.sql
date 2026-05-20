-- Add servings column to recipes table
ALTER TABLE recipes ADD COLUMN IF NOT EXISTS servings INTEGER DEFAULT 4 NOT NULL;
