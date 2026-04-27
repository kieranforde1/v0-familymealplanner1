import json
import os
from supabase import create_client, Client

# Initialize Supabase client
url: str = os.environ.get("SUPABASE_URL")
key: str = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
supabase: Client = create_client(url, key)

# System user email for shared account
SYSTEM_USER_EMAIL = "system@familymealplanner.local"
SYSTEM_USER_PASSWORD = "system-user-password-12345"

def get_or_create_system_user():
    """Get or create the system user for shared data access"""
    try:
        # Try to sign in with existing user
        response = supabase.auth.sign_in_with_password({
            "email": SYSTEM_USER_EMAIL,
            "password": SYSTEM_USER_PASSWORD
        })
        print(f"✓ System user found: {response.user.id}")
        return response.user.id
    except Exception as e:
        # User doesn't exist, create it
        try:
            response = supabase.auth.admin.create_user({
                "email": SYSTEM_USER_EMAIL,
                "password": SYSTEM_USER_PASSWORD,
                "email_confirm": True
            })
            print(f"✓ System user created: {response.user.id}")
            return response.user.id
        except Exception as create_error:
            print(f"✗ Error creating system user: {create_error}")
            raise

def migrate_recipes(recipes_data, user_id):
    """Migrate recipes with their ingredients and instructions"""
    print(f"\n📚 Migrating {len(recipes_data)} recipes...")
    
    recipe_id_map = {}  # Map old IDs to new UUIDs
    
    for recipe in recipes_data:
        try:
            # Insert recipe
            recipe_result = supabase.table("recipes").insert({
                "name": recipe["name"],
                "cooking_time": recipe["cooking_time"],
                "image": recipe["image"],
                "user_id": user_id
            }).execute()
            
            new_recipe_id = recipe_result.data[0]["id"]
            recipe_id_map[recipe["id"]] = new_recipe_id
            
            # Insert ingredients
            if "ingredients" in recipe and recipe["ingredients"]:
                ingredients = [
                    {
                        "recipe_id": new_recipe_id,
                        "item": ing["item"],
                        "amount": ing["amount"],
                        "category": ing["category"]
                    }
                    for ing in recipe["ingredients"]
                ]
                supabase.table("ingredients").insert(ingredients).execute()
            
            # Insert instructions
            if "instructions" in recipe and recipe["instructions"]:
                instructions = [
                    {
                        "recipe_id": new_recipe_id,
                        "step_number": inst["step_number"],
                        "instruction": inst["instruction"]
                    }
                    for inst in recipe["instructions"]
                ]
                supabase.table("instructions").insert(instructions).execute()
            
            print(f"  ✓ {recipe['name']}")
            
        except Exception as e:
            print(f"  ✗ Error migrating recipe '{recipe['name']}': {e}")
    
    return recipe_id_map

def migrate_pantry_items(pantry_data, user_id):
    """Migrate pantry items"""
    print(f"\n🥫 Migrating {len(pantry_data)} pantry items...")
    
    # Remove duplicates (keep first occurrence)
    seen_items = set()
    unique_items = []
    for item in pantry_data:
        item_name = item["item"].lower()
        if item_name not in seen_items:
            seen_items.add(item_name)
            unique_items.append(item)
    
    print(f"  (Removed {len(pantry_data) - len(unique_items)} duplicates)")
    
    try:
        pantry_items = [
            {
                "item": item["item"],
                "user_id": user_id
            }
            for item in unique_items
        ]
        
        # Insert in batches to avoid timeout
        batch_size = 50
        for i in range(0, len(pantry_items), batch_size):
            batch = pantry_items[i:i + batch_size]
            supabase.table("pantry_items").insert(batch).execute()
            print(f"  ✓ Inserted batch {i // batch_size + 1} ({len(batch)} items)")
        
        print(f"  ✓ Total: {len(unique_items)} pantry items migrated")
        
    except Exception as e:
        print(f"  ✗ Error migrating pantry items: {e}")

def migrate_shopping_lists(shopping_lists_data, user_id, recipe_id_map):
    """Migrate shopping lists with recipe relationships"""
    print(f"\n🛒 Migrating {len(shopping_lists_data)} shopping lists...")
    
    for shopping_list in shopping_lists_data:
        try:
            # Insert shopping list
            list_result = supabase.table("shopping_lists").insert({
                "name": shopping_list["id"],  # Use old ID as name for reference
                "user_id": user_id,
                "shopped": shopping_list.get("shopped", False)
            }).execute()
            
            new_list_id = list_result.data[0]["id"]
            
            # Insert recipe relationships
            if "recipes" in shopping_list and shopping_list["recipes"]:
                list_recipes = []
                for recipe_ref in shopping_list["recipes"]:
                    old_recipe_id = recipe_ref["id"]
                    if old_recipe_id in recipe_id_map:
                        list_recipes.append({
                            "shopping_list_id": new_list_id,
                            "recipe_id": recipe_id_map[old_recipe_id],
                            "use_by_date": recipe_ref.get("useByDate")
                        })
                
                if list_recipes:
                    supabase.table("shopping_list_recipes").insert(list_recipes).execute()
            
            print(f"  ✓ {shopping_list['id']} ({len(shopping_list.get('recipes', []))} recipes)")
            
        except Exception as e:
            print(f"  ✗ Error migrating shopping list '{shopping_list['id']}': {e}")

def main():
    print("=" * 60)
    print("Family Meal Planner - Data Migration")
    print("=" * 60)
    
    # Load JSON data from the read-only context
    json_path = "../user_read_only_context/text_attachments/meal-planner-backup-2025-10-23-e8bHa.json"
    
    try:
        with open(json_path, 'r') as f:
            data = json.load(f)
        print(f"✓ Loaded backup file")
        print(f"  - Recipes: {len(data.get('recipes', []))}")
        print(f"  - Pantry Items: {len(data.get('pantryItems', []))}")
        print(f"  - Shopping Lists: {len(data.get('shoppingLists', []))}")
    except Exception as e:
        print(f"✗ Error loading JSON file: {e}")
        return
    
    # Get or create system user
    try:
        user_id = get_or_create_system_user()
    except Exception as e:
        print(f"✗ Failed to get/create system user: {e}")
        return
    
    # Migrate data
    recipe_id_map = migrate_recipes(data.get("recipes", []), user_id)
    migrate_pantry_items(data.get("pantryItems", []), user_id)
    migrate_shopping_lists(data.get("shoppingLists", []), user_id, recipe_id_map)
    
    print("\n" + "=" * 60)
    print("✓ Migration completed!")
    print("=" * 60)

if __name__ == "__main__":
    main()
