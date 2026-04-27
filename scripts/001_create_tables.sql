-- Create recipes table
CREATE TABLE IF NOT EXISTS recipes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  cooking_time INTEGER NOT NULL, -- in minutes
  image TEXT, -- emoji or image URL
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE
);

-- Create ingredients table
CREATE TABLE IF NOT EXISTS ingredients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipe_id UUID REFERENCES recipes(id) ON DELETE CASCADE,
  item TEXT NOT NULL,
  amount TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('fruit & veg', 'meat', 'dairy', 'cupboard', 'bread', 'freezer')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create instructions table
CREATE TABLE IF NOT EXISTS instructions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipe_id UUID REFERENCES recipes(id) ON DELETE CASCADE,
  step_number INTEGER NOT NULL,
  instruction TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create weekly_picks table for meal planning
CREATE TABLE IF NOT EXISTS weekly_picks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipe_id UUID REFERENCES recipes(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  week_start DATE NOT NULL, -- Monday of the week
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(recipe_id, user_id, week_start)
);

-- Create pantry_items table
CREATE TABLE IF NOT EXISTS pantry_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item TEXT NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(item, user_id)
);

-- Enable Row Level Security
ALTER TABLE recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE ingredients ENABLE ROW LEVEL SECURITY;
ALTER TABLE instructions ENABLE ROW LEVEL SECURITY;
ALTER TABLE weekly_picks ENABLE ROW LEVEL SECURITY;
ALTER TABLE pantry_items ENABLE ROW LEVEL SECURITY;

-- RLS Policies for recipes
CREATE POLICY "Users can view their own recipes" ON recipes FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own recipes" ON recipes FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own recipes" ON recipes FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete their own recipes" ON recipes FOR DELETE USING (auth.uid() = user_id);

-- RLS Policies for ingredients
CREATE POLICY "Users can view ingredients of their recipes" ON ingredients FOR SELECT USING (
  EXISTS (SELECT 1 FROM recipes WHERE recipes.id = ingredients.recipe_id AND recipes.user_id = auth.uid())
);
CREATE POLICY "Users can insert ingredients for their recipes" ON ingredients FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM recipes WHERE recipes.id = ingredients.recipe_id AND recipes.user_id = auth.uid())
);
CREATE POLICY "Users can update ingredients of their recipes" ON ingredients FOR UPDATE USING (
  EXISTS (SELECT 1 FROM recipes WHERE recipes.id = ingredients.recipe_id AND recipes.user_id = auth.uid())
);
CREATE POLICY "Users can delete ingredients of their recipes" ON ingredients FOR DELETE USING (
  EXISTS (SELECT 1 FROM recipes WHERE recipes.id = ingredients.recipe_id AND recipes.user_id = auth.uid())
);

-- RLS Policies for instructions
CREATE POLICY "Users can view instructions of their recipes" ON instructions FOR SELECT USING (
  EXISTS (SELECT 1 FROM recipes WHERE recipes.id = instructions.recipe_id AND recipes.user_id = auth.uid())
);
CREATE POLICY "Users can insert instructions for their recipes" ON instructions FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM recipes WHERE recipes.id = instructions.recipe_id AND recipes.user_id = auth.uid())
);
CREATE POLICY "Users can update instructions of their recipes" ON instructions FOR UPDATE USING (
  EXISTS (SELECT 1 FROM recipes WHERE recipes.id = instructions.recipe_id AND recipes.user_id = auth.uid())
);
CREATE POLICY "Users can delete instructions of their recipes" ON instructions FOR DELETE USING (
  EXISTS (SELECT 1 FROM recipes WHERE recipes.id = instructions.recipe_id AND recipes.user_id = auth.uid())
);

-- RLS Policies for weekly_picks
CREATE POLICY "Users can view their own weekly picks" ON weekly_picks FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own weekly picks" ON weekly_picks FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own weekly picks" ON weekly_picks FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete their own weekly picks" ON weekly_picks FOR DELETE USING (auth.uid() = user_id);

-- RLS Policies for pantry_items
CREATE POLICY "Users can view their own pantry items" ON pantry_items FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own pantry items" ON pantry_items FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own pantry items" ON pantry_items FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete their own pantry items" ON pantry_items FOR DELETE USING (auth.uid() = user_id);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_recipes_user_id ON recipes(user_id);
CREATE INDEX IF NOT EXISTS idx_ingredients_recipe_id ON ingredients(recipe_id);
CREATE INDEX IF NOT EXISTS idx_instructions_recipe_id ON instructions(recipe_id);
CREATE INDEX IF NOT EXISTS idx_weekly_picks_user_id ON weekly_picks(user_id);
CREATE INDEX IF NOT EXISTS idx_weekly_picks_week_start ON weekly_picks(week_start);
CREATE INDEX IF NOT EXISTS idx_pantry_items_user_id ON pantry_items(user_id);
