export interface Recipe {
  id: string
  name: string
  cooking_time: number
  servings: number
  // breakfast, lunch, dinner, dessert, snack
  meal_types?: string[]
  image: string
  created_at: string
  updated_at: string
  user_id: string
  ingredients: Ingredient[]
  instructions: Instruction[]
  rating: number | null
  times_planned: number
  calories_per_portion: number | null
}

export interface Ingredient {
  id: string
  recipe_id: string
  item: string
  amount: string
  category: "fruit & veg" | "meat" | "dairy" | "cupboard" | "bread" | "freezer" | "other"
  created_at: string
}

export interface Instruction {
  id: string
  recipe_id: string
  step_number: number
  instruction: string
  created_at: string
}

export interface PantryItem {
  id: string
  item: string
  // How much is left, when known (e.g. leftovers recorded from an Ocado basket)
  qty?: number | null
  unit?: "g" | "ml" | "each" | null
  user_id: string
  created_at: string
  checked?: boolean
}

export interface ShoppingListItem {
  item: string
  amount: string
  category: string
  recipes: string[]
  inCart?: boolean
}
