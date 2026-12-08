import { supabaseAdmin } from "@/lib/supabase/server"
import { NextResponse } from "next/server"
import { MEAL_SLOTS } from "@/lib/meals"
import { takeFromFreezer, useStockForRecipe } from "@/lib/orders/stock"
import { plannedPortions } from "@/lib/meals"

export async function PUT(req: Request, { params }: { params: Promise<{ id: string; recipeId: string }> }) {
  try {
    const body = await req.json()
    const { id: listId, recipeId } = await params

    // Either or both of: use_by_date, portions (a positive whole number, or null for the recipe's own servings)
    const update: Record<string, unknown> = {}
    if ("use_by_date" in body) update.use_by_date = body.use_by_date
    if ("portions" in body) {
      const p = body.portions
      if (p !== null && !(Number.isInteger(p) && p > 0 && p <= 100)) {
        return NextResponse.json({ error: "portions must be a whole number from 1 to 100" }, { status: 400 })
      }
      update.portions = p
    }
    if ("meal_slot" in body) {
      if (!MEAL_SLOTS.includes(body.meal_slot)) return NextResponse.json({ error: "Unknown meal slot" }, { status: 400 })
      update.meal_slot = body.meal_slot
    }
    if ("times" in body) {
      if (!(Number.isInteger(body.times) && body.times >= 1 && body.times <= 21)) {
        return NextResponse.json({ error: "times must be a whole number from 1 to 21" }, { status: 400 })
      }
      update.times = body.times
    }
    if ("from_freezer" in body) update.from_freezer = body.from_freezer === true
    // Only take ingredients out of stock the first time it's marked cooked
    let newlyCooked = false
    if ("cooked" in body) {
      const { data: current } = await supabaseAdmin
        .from("shopping_list_recipes")
        .select("cooked_at")
        .eq("shopping_list_id", listId)
        .eq("recipe_id", recipeId)
        .maybeSingle()
      newlyCooked = body.cooked === true && !current?.cooked_at
      update.cooked_at = body.cooked ? current?.cooked_at ?? new Date().toISOString() : null
    }
    if (Object.keys(update).length === 0) return NextResponse.json({ error: "Nothing to update" }, { status: 400 })

    const { error: updateError } = await supabaseAdmin
      .from("shopping_list_recipes")
      .update(update)
      .eq("shopping_list_id", listId)
      .eq("recipe_id", recipeId)

    if (updateError) throw updateError

    // Cooked: take what the recipe used out of stock
    // From the freezer: take the portions eaten out of the freezer instead
    let usedFromStock: string[] = []
    if (newlyCooked) {
      const [{ data: recipe }, { data: link }] = await Promise.all([
        supabaseAdmin.from("recipes").select("name, servings, ingredients ( item, amount, category )").eq("id", recipeId).single(),
        supabaseAdmin
          .from("shopping_list_recipes")
          .select("portions, times, from_freezer")
          .eq("shopping_list_id", listId)
          .eq("recipe_id", recipeId)
          .single(),
      ])
      if (recipe && link?.from_freezer) {
        const portions = plannedPortions(recipe.servings, link.portions, link.times) ?? recipe.servings ?? 1
        const taken = await takeFromFreezer(recipeId, portions).catch(() => 0)
        if (taken > 0) usedFromStock = [`${recipe.name} (${taken} portion${taken === 1 ? "" : "s"} from the freezer)`]
      } else if (recipe) {
        usedFromStock = await useStockForRecipe(recipe, plannedPortions(recipe.servings, link?.portions, link?.times) ?? null).catch(
          () => [],
        )
      }
    }

    return NextResponse.json({ success: true, usedFromStock })
  } catch (error) {
    console.error("Error updating recipe in list:", error)
    return NextResponse.json({ error: "Failed to update recipe in list" }, { status: 500 })
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string; recipeId: string }> }) {
  try {
    const { id: listId, recipeId } = await params

    const { error: deleteError } = await supabaseAdmin
      .from("shopping_list_recipes")
      .delete()
      .eq("shopping_list_id", listId)
      .eq("recipe_id", recipeId)

    if (deleteError) throw deleteError

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[v0] Error removing recipe from list:", error)
    return NextResponse.json({ error: "Failed to remove recipe from list" }, { status: 500 })
  }
}
