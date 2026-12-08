import { supabaseAdmin } from "@/lib/supabase/server"
import { NextResponse } from "next/server"
import { defaultSlot } from "@/lib/meals"

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const body = await req.json()
    const { recipe_id, use_by_date } = body
    const fromFreezer = body.from_freezer === true
    const { id: listId } = await params

    const { data: recipe } = await supabaseAdmin.from("recipes").select("meal_types").eq("id", recipe_id).maybeSingle()
    // From the freezer: plan all the portions that are frozen
    let portions: number | null = null
    if (fromFreezer) {
      const { data: batches } = await supabaseAdmin
        .from("stock_items")
        .select("quantity")
        .eq("recipe_id", recipe_id)
        .eq("status", "in_stock")
      const total = Math.round((batches ?? []).reduce((sum, b) => sum + Number(b.quantity), 0))
      if (total > 0) portions = Math.min(total, 100)
    }
    const { error: insertError } = await supabaseAdmin.from("shopping_list_recipes").insert({
      shopping_list_id: listId,
      recipe_id,
      use_by_date: use_by_date || null,
      meal_slot: defaultSlot(recipe ?? {}),
      from_freezer: fromFreezer,
      portions,
    })

    if (insertError) {
      if (insertError.code === "23505") {
        return NextResponse.json({ error: "Recipe already in list" }, { status: 400 })
      }
      throw insertError
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[v0] Error adding recipe to list:", error)
    return NextResponse.json({ error: "Failed to add recipe to list" }, { status: 500 })
  }
}
