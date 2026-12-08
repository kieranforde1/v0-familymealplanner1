-- Newer Supabase projects don't give the server access to new tables by default.
GRANT ALL ON TABLE
  recipes, ingredients, instructions, weekly_picks, pantry_items,
  shopping_lists, shopping_list_recipes, recipe_versions
TO service_role;
