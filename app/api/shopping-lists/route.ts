import { supabaseAdmin } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export async function GET() {
  try {
    const { data: lists, error: listsError } = await supabaseAdmin
      .from("shopping_lists")
      .select(
        `
        *,
        shopping_list_recipes (
          recipe_id,
          use_by_date,
          portions,
          meal_slot,
          times,
          cooked_at,
          from_freezer
        )
      `,
      )
      .order("created_at", { ascending: false })

    if (listsError) throw listsError

    return NextResponse.json({ data: lists })
  } catch (error) {
    console.error("[v0] Error fetching shopping lists:", error)
    return NextResponse.json({ error: "Failed to fetch shopping lists" }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { name = "New Group" } = body

    const { data: newList, error: createError } = await supabaseAdmin
      .from("shopping_lists")
      .insert({
        name,
        shopped: false,
      })
      .select()
      .single()

    if (createError) throw createError

    return NextResponse.json({ data: newList })
  } catch (error) {
    console.error("[v0] Error creating shopping list:", error)
    return NextResponse.json({ error: "Failed to create shopping list" }, { status: 500 })
  }
}

export async function DELETE() {
  try {
    const { error: deleteError } = await supabaseAdmin
      .from("shopping_lists")
      .delete()
      .neq("id", "00000000-0000-0000-0000-000000000000")

    if (deleteError) throw deleteError

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[v0] Error clearing shopping lists:", error)
    return NextResponse.json({ error: "Failed to clear shopping lists" }, { status: 500 })
  }
}
