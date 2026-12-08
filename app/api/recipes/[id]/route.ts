import { cleanMealTypes } from "@/lib/meals"
import { supabaseAdmin } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const body = await req.json()
    const { name, cooking_time, servings, calories_per_portion, image, ingredients, instructions } = body
    const meal_types = cleanMealTypes(body.meal_types)
    const { id: recipeId } = await params

    // Snapshot current recipe before overwriting (for version history)
    const { data: currentRecipe } = await supabaseAdmin
      .from("recipes")
      .select(`*, ingredients(*), instructions(*)`)
      .eq("id", recipeId)
      .single()

    if (currentRecipe) {
      const snapshot = {
        name: currentRecipe.name,
        cooking_time: currentRecipe.cooking_time,
        image: currentRecipe.image,
        ingredients: currentRecipe.ingredients.map((i: any) => ({
          item: i.item, amount: i.amount, category: i.category,
        })),
        instructions: currentRecipe.instructions
          .sort((a: any, b: any) => a.step_number - b.step_number)
          .map((i: any) => i.instruction),
      }
      // Insert version snapshot (ignore error — history is best-effort)
      await supabaseAdmin.from("recipe_versions").insert({ recipe_id: recipeId, snapshot })
      // Prune to last 10 versions
      const { data: versions } = await supabaseAdmin
        .from("recipe_versions")
        .select("id, created_at")
        .eq("recipe_id", recipeId)
        .order("created_at", { ascending: false })
      if (versions && versions.length > 10) {
        const toDelete = versions.slice(10).map((v: any) => v.id)
        await supabaseAdmin.from("recipe_versions").delete().in("id", toDelete)
      }
    }

    // Update recipe
    const updateFields: Record<string, unknown> = {
      name,
      cooking_time,
      image,
      updated_at: new Date().toISOString(),
    }
    if (servings !== undefined) updateFields.servings = servings
    if (meal_types) updateFields.meal_types = meal_types
    if (calories_per_portion !== undefined) updateFields.calories_per_portion = calories_per_portion

    const { error: recipeError } = await supabaseAdmin
      .from("recipes")
      .update(updateFields)
      .eq("id", recipeId)

    if (recipeError) throw recipeError

    // Delete existing ingredients and instructions
    await supabaseAdmin.from("ingredients").delete().eq("recipe_id", recipeId)
    await supabaseAdmin.from("instructions").delete().eq("recipe_id", recipeId)

    // Insert new ingredients
    if (ingredients && ingredients.length > 0) {
      const { error: ingredientsError } = await supabaseAdmin.from("ingredients").insert(
        ingredients.map((ing: any) => ({
          recipe_id: recipeId,
          item: ing.item,
          amount: ing.amount,
          category: ing.category,
        })),
      )

      if (ingredientsError) throw ingredientsError
    }

    // Insert new instructions
    if (instructions && instructions.length > 0) {
      const { error: instructionsError } = await supabaseAdmin.from("instructions").insert(
        instructions.map((inst: string, index: number) => ({
          recipe_id: recipeId,
          step_number: index + 1,
          instruction: inst,
        })),
      )

      if (instructionsError) throw instructionsError
    }

    // Fetch the updated recipe with nested data
    const { data: updatedRecipe } = await supabaseAdmin
      .from("recipes")
      .select(
        `
        *,
        ingredients (*),
        instructions (*)
      `,
      )
      .eq("id", recipeId)
      .single()

    return NextResponse.json({ data: updatedRecipe })
  } catch (error) {
    console.error("[v0] Error updating recipe:", error)
    return NextResponse.json({ error: "Failed to update recipe" }, { status: 500 })
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: recipeId } = await params

    const { error } = await supabaseAdmin.from("recipes").delete().eq("id", recipeId)

    if (error) throw error

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[v0] Error deleting recipe:", error)
    return NextResponse.json({ error: "Failed to delete recipe" }, { status: 500 })
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const body = await req.json()
    const { id: recipeId } = await params

    // Only allow updating specific fields via PATCH
    const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() }

    if ('rating' in body) updateData.rating = body.rating
    if ('times_planned' in body) updateData.times_planned = body.times_planned
    if ('calories_per_portion' in body) updateData.calories_per_portion = body.calories_per_portion

    const { data, error } = await supabaseAdmin
      .from("recipes")
      .update(updateData)
      .eq("id", recipeId)
      .select()
      .single()

    if (error) throw error

    return NextResponse.json({ data })
  } catch (error) {
    console.error("[v0] Error patching recipe:", error)
    return NextResponse.json({ error: "Failed to update recipe" }, { status: 500 })
  }
}
