import { supabaseAdmin } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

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
    if (Object.keys(update).length === 0) return NextResponse.json({ error: "Nothing to update" }, { status: 400 })

    const { error: updateError } = await supabaseAdmin
      .from("shopping_list_recipes")
      .update(update)
      .eq("shopping_list_id", listId)
      .eq("recipe_id", recipeId)

    if (updateError) throw updateError

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[v0] Error updating recipe in list:", error)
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
