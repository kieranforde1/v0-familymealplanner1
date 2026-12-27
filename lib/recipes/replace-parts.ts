import { supabaseAdmin } from "@/lib/supabase/server"

interface IngredientInput {
  item: string
  amount: string
  category: string
}

/**
 * Swaps a recipe's ingredients and steps for new ones. The new rows go in before the
 * old ones are deleted, so a rejected row (e.g. an unknown category) can't empty the recipe.
 */
export async function replaceRecipeParts(recipeId: string, ingredients: IngredientInput[], instructions: string[]) {
  const [oldIngredients, oldInstructions] = await Promise.all([
    supabaseAdmin.from("ingredients").select("id").eq("recipe_id", recipeId),
    supabaseAdmin.from("instructions").select("id").eq("recipe_id", recipeId),
  ])
  if (oldIngredients.error) throw oldIngredients.error
  if (oldInstructions.error) throw oldInstructions.error

  let addedIngredients: string[] = []
  if (ingredients.length > 0) {
    const { data, error } = await supabaseAdmin
      .from("ingredients")
      .insert(ingredients.map((i) => ({ recipe_id: recipeId, item: i.item, amount: i.amount, category: i.category })))
      .select("id")
    if (error) throw error
    addedIngredients = data.map((r) => r.id)
  }

  if (instructions.length > 0) {
    const { error } = await supabaseAdmin
      .from("instructions")
      .insert(instructions.map((instruction, index) => ({ recipe_id: recipeId, step_number: index + 1, instruction })))
    if (error) {
      if (addedIngredients.length) await supabaseAdmin.from("ingredients").delete().in("id", addedIngredients)
      throw error
    }
  }

  const oldIngredientIds = oldIngredients.data.map((r) => r.id)
  const oldInstructionIds = oldInstructions.data.map((r) => r.id)
  if (oldIngredientIds.length) {
    const { error } = await supabaseAdmin.from("ingredients").delete().in("id", oldIngredientIds)
    if (error) throw error
  }
  if (oldInstructionIds.length) {
    const { error } = await supabaseAdmin.from("instructions").delete().in("id", oldInstructionIds)
    if (error) throw error
  }
}
