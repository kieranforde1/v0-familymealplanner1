-- Create shopping_lists table
CREATE TABLE IF NOT EXISTS shopping_lists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  shopped BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create shopping_list_recipes junction table (many-to-many with use_by_date)
CREATE TABLE IF NOT EXISTS shopping_list_recipes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shopping_list_id UUID REFERENCES shopping_lists(id) ON DELETE CASCADE,
  recipe_id UUID REFERENCES recipes(id) ON DELETE CASCADE,
  use_by_date DATE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(shopping_list_id, recipe_id)
);

-- Enable Row Level Security
ALTER TABLE shopping_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE shopping_list_recipes ENABLE ROW LEVEL SECURITY;

-- RLS Policies for shopping_lists
CREATE POLICY "Users can view their own shopping lists" ON shopping_lists FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own shopping lists" ON shopping_lists FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own shopping lists" ON shopping_lists FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete their own shopping lists" ON shopping_lists FOR DELETE USING (auth.uid() = user_id);

-- RLS Policies for shopping_list_recipes
CREATE POLICY "Users can view recipes in their shopping lists" ON shopping_list_recipes FOR SELECT USING (
  EXISTS (SELECT 1 FROM shopping_lists WHERE shopping_lists.id = shopping_list_recipes.shopping_list_id AND shopping_lists.user_id = auth.uid())
);
CREATE POLICY "Users can insert recipes into their shopping lists" ON shopping_list_recipes FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM shopping_lists WHERE shopping_lists.id = shopping_list_recipes.shopping_list_id AND shopping_lists.user_id = auth.uid())
);
CREATE POLICY "Users can update recipes in their shopping lists" ON shopping_list_recipes FOR UPDATE USING (
  EXISTS (SELECT 1 FROM shopping_lists WHERE shopping_lists.id = shopping_list_recipes.shopping_list_id AND shopping_lists.user_id = auth.uid())
);
CREATE POLICY "Users can delete recipes from their shopping lists" ON shopping_list_recipes FOR DELETE USING (
  EXISTS (SELECT 1 FROM shopping_lists WHERE shopping_lists.id = shopping_list_recipes.shopping_list_id AND shopping_lists.user_id = auth.uid())
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_shopping_lists_user_id ON shopping_lists(user_id);
CREATE INDEX IF NOT EXISTS idx_shopping_list_recipes_shopping_list_id ON shopping_list_recipes(shopping_list_id);
CREATE INDEX IF NOT EXISTS idx_shopping_list_recipes_recipe_id ON shopping_list_recipes(recipe_id);
