-- Add rating column to recipes table (1-5 stars, nullable)
ALTER TABLE recipes ADD COLUMN IF NOT EXISTS rating INTEGER DEFAULT NULL;

-- Add times_planned column to track how often a recipe has been added to meal planning
ALTER TABLE recipes ADD COLUMN IF NOT EXISTS times_planned INTEGER DEFAULT 0;

-- Add constraint to ensure rating is between 1 and 5
ALTER TABLE recipes ADD CONSTRAINT rating_check CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5));
