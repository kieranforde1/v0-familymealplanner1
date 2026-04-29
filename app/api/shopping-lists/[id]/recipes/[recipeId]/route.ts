import { supabaseAdmin } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export async function PUT(req: Request, { params }: { params: Promise<{ id: string; recipeId: string }> }) {
  try {
    const body = await req.json()
    const { use_by_date } = body
    const { id: listId, recipeId } = await params

    const { error: updateError } = await supabaseAdmin
      .from("shopping_list_recipes")
      .update({ use_by_date })
      .eq("shopping_list_id", listId)
      .eq("recipe_id", recipeId)

    if (updateError) throw updateError

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[v0] Error updating use by date:", error)
    return NextResponse.json({ error: "Failed to update use by date" }, { status: 500 })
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
