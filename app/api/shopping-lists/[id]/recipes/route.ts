import { supabaseAdmin } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const body = await req.json()
    const { recipe_id, use_by_date } = body
    const listId = params.id

    const { count, error: checkError } = await supabaseAdmin
      .from("shopping_list_recipes")
      .select("*", { count: "exact", head: true })
      .eq("shopping_list_id", listId)
      .eq("recipe_id", recipe_id)

    if (checkError) throw checkError

    if ((count || 0) > 0) {
      return NextResponse.json({ error: "Recipe already in list" }, { status: 400 })
    }

    const { error: insertError } = await supabaseAdmin.from("shopping_list_recipes").insert({
      shopping_list_id: listId,
      recipe_id,
      use_by_date: use_by_date || null,
    })

    if (insertError) throw insertError

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[v0] Error adding recipe to list:", error)
    return NextResponse.json({ error: "Failed to add recipe to list" }, { status: 500 })
  }
}
