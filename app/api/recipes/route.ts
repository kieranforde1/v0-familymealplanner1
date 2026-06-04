import { supabaseAdmin } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export async function GET() {
  try {
    console.log("[v0] Fetching recipes from Supabase...")
    console.log("[v0] Supabase URL:", process.env.NEXT_PUBLIC_SUPABASE_URL ? "Set" : "Missing")
    console.log("[v0] Service Role Key:", process.env.SUPABASE_SERVICE_ROLE_KEY ? "Set" : "Missing")

    const { data: recipes, error } = await supabaseAdmin
      .from("recipes")
      .select(
        `
        *,
        ingredients (*),
        instructions (*)
      `,
      )
      .order("created_at", { ascending: false })

    if (error) {
      console.error("[v0] Supabase error:", error)
      throw error
    }

    console.log("[v0] Fetched recipes count:", recipes?.length || 0)

    // Sort instructions by step_number
    const sortedRecipes = (recipes || []).map((recipe) => ({
      ...recipe,
      instructions: (recipe.instructions || []).sort((a: any, b: any) => a.step_number - b.step_number),
    }))

    return NextResponse.json({ data: sortedRecipes })
  } catch (error) {
    console.error("[v0] Error fetching recipes:", error)
    return NextResponse.json({ error: "Failed to fetch recipes" }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { name, cooking_time, servings, calories_per_portion, image, ingredients, instructions } = body

    // Insert recipe
    const recipeRow: Record<string, unknown> = { name, cooking_time, servings: servings ?? 4, image }
    if (calories_per_portion !== undefined) recipeRow.calories_per_portion = calories_per_portion

    const { data: newRecipe, error: recipeError } = await supabaseAdmin
      .from("recipes")
      .insert(recipeRow)
      .select()
      .single()

    if (recipeError) throw recipeError

    // Insert ingredients
    if (ingredients && ingredients.length > 0) {
      const { error: ingredientsError } = await supabaseAdmin.from("ingredients").insert(
        ingredients.map((ing: any) => ({
          recipe_id: newRecipe.id,
          item: ing.item,
          amount: ing.amount,
          category: ing.category,
        })),
      )

      if (ingredientsError) throw ingredientsError
    }

    // Insert instructions
    if (instructions && instructions.length > 0) {
      const { error: instructionsError } = await supabaseAdmin.from("instructions").insert(
        instructions.map((inst: string, index: number) => ({
          recipe_id: newRecipe.id,
          step_number: index + 1,
          instruction: inst,
        })),
      )

      if (instructionsError) throw instructionsError
    }

    // Fetch the complete recipe with nested data
    const { data: completeRecipe } = await supabaseAdmin
      .from("recipes")
      .select(
        `
        *,
        ingredients (*),
        instructions (*)
      `,
      )
      .eq("id", newRecipe.id)
      .single()

    return NextResponse.json({ data: completeRecipe })
  } catch (error) {
    console.error("[v0] Error creating recipe:", error)
    return NextResponse.json({ error: "Failed to create recipe" }, { status: 500 })
  }
}
