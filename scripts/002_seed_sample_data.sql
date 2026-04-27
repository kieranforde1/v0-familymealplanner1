-- Insert sample recipes (these will be inserted for the authenticated user)
-- Note: This script should be run after user authentication is set up

-- Sample Recipe 1: Spaghetti Carbonara
DO $$
DECLARE
    recipe_id UUID;
    user_uuid UUID;
BEGIN
    -- Get the current authenticated user ID
    user_uuid := auth.uid();
    
    -- Only insert if user is authenticated
    IF user_uuid IS NOT NULL THEN
        -- Insert recipe
        INSERT INTO recipes (name, cooking_time, image, user_id)
        VALUES ('Spaghetti Carbonara', 25, '🍝', user_uuid)
        RETURNING id INTO recipe_id;
        
        -- Insert ingredients
        INSERT INTO ingredients (recipe_id, item, amount, category) VALUES
        (recipe_id, 'Spaghetti', '400g', 'cupboard'),
        (recipe_id, 'Bacon', '200g', 'meat'),
        (recipe_id, 'Eggs', '4 large', 'dairy'),
        (recipe_id, 'Parmesan cheese', '100g grated', 'dairy'),
        (recipe_id, 'Black pepper', 'to taste', 'cupboard'),
        (recipe_id, 'Salt', 'to taste', 'cupboard');
        
        -- Insert instructions
        INSERT INTO instructions (recipe_id, step_number, instruction) VALUES
        (recipe_id, 1, 'Bring a large pot of salted water to boil and cook spaghetti according to package directions.'),
        (recipe_id, 2, 'While pasta cooks, fry bacon in a large pan until crispy.'),
        (recipe_id, 3, 'In a bowl, whisk together eggs, grated parmesan, and black pepper.'),
        (recipe_id, 4, 'Drain pasta, reserving 1 cup of pasta water.'),
        (recipe_id, 5, 'Add hot pasta to the pan with bacon, remove from heat.'),
        (recipe_id, 6, 'Quickly stir in egg mixture, adding pasta water as needed to create a creamy sauce.');
    END IF;
END $$;

-- Sample Recipe 2: Chicken Stir Fry
DO $$
DECLARE
    recipe_id UUID;
    user_uuid UUID;
BEGIN
    user_uuid := auth.uid();
    
    IF user_uuid IS NOT NULL THEN
        INSERT INTO recipes (name, cooking_time, image, user_id)
        VALUES ('Chicken Stir Fry', 20, '🥘', user_uuid)
        RETURNING id INTO recipe_id;
        
        INSERT INTO ingredients (recipe_id, item, amount, category) VALUES
        (recipe_id, 'Chicken breast', '500g sliced', 'meat'),
        (recipe_id, 'Bell peppers', '2 mixed colors', 'fruit & veg'),
        (recipe_id, 'Broccoli', '1 head', 'fruit & veg'),
        (recipe_id, 'Soy sauce', '3 tbsp', 'cupboard'),
        (recipe_id, 'Garlic', '3 cloves', 'fruit & veg'),
        (recipe_id, 'Ginger', '1 inch piece', 'fruit & veg'),
        (recipe_id, 'Vegetable oil', '2 tbsp', 'cupboard'),
        (recipe_id, 'Rice', '2 cups cooked', 'cupboard');
        
        INSERT INTO instructions (recipe_id, step_number, instruction) VALUES
        (recipe_id, 1, 'Heat oil in a large wok or frying pan over high heat.'),
        (recipe_id, 2, 'Add chicken and cook until golden brown, about 5-6 minutes.'),
        (recipe_id, 3, 'Add garlic and ginger, stir for 30 seconds until fragrant.'),
        (recipe_id, 4, 'Add vegetables and stir-fry for 3-4 minutes until tender-crisp.'),
        (recipe_id, 5, 'Add soy sauce and toss everything together.'),
        (recipe_id, 6, 'Serve immediately over cooked rice.');
    END IF;
END $$;

-- Sample Recipe 3: Margherita Pizza
DO $$
DECLARE
    recipe_id UUID;
    user_uuid UUID;
BEGIN
    user_uuid := auth.uid();
    
    IF user_uuid IS NOT NULL THEN
        INSERT INTO recipes (name, cooking_time, image, user_id)
        VALUES ('Margherita Pizza', 30, '🍕', user_uuid)
        RETURNING id INTO recipe_id;
        
        INSERT INTO ingredients (recipe_id, item, amount, category) VALUES
        (recipe_id, 'Pizza dough', '1 ball', 'bread'),
        (recipe_id, 'Tomato sauce', '1/2 cup', 'cupboard'),
        (recipe_id, 'Mozzarella cheese', '200g sliced', 'dairy'),
        (recipe_id, 'Fresh basil', '1 bunch', 'fruit & veg'),
        (recipe_id, 'Olive oil', '2 tbsp', 'cupboard'),
        (recipe_id, 'Salt', 'pinch', 'cupboard');
        
        INSERT INTO instructions (recipe_id, step_number, instruction) VALUES
        (recipe_id, 1, 'Preheat oven to 220°C (200°C fan).'),
        (recipe_id, 2, 'Roll out pizza dough on a floured surface.'),
        (recipe_id, 3, 'Transfer to a baking tray and spread with tomato sauce.'),
        (recipe_id, 4, 'Top with mozzarella slices and drizzle with olive oil.'),
        (recipe_id, 5, 'Bake for 12-15 minutes until crust is golden and cheese is bubbly.'),
        (recipe_id, 6, 'Remove from oven, top with fresh basil leaves and serve.');
    END IF;
END $$;
