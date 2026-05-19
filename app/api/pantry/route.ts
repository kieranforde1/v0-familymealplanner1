import { supabaseAdmin } from "@/lib/supabase/server"
import { NextResponse } from "next/server"
import { ingredientsMatch, normalizeIngredient } from "@/lib/utils/ingredient-matcher"

export async function GET() {
  try {
    const { data: items, error } = await supabaseAdmin
      .from("pantry_items")
      .select("*")
      .order("item", { ascending: true })

    if (error) throw error

    return NextResponse.json({ data: items })
  } catch (error) {
    console.error("[v0] Error fetching pantry items:", error)
    return NextResponse.json({ error: "Failed to fetch pantry items" }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { item } = body

    const trimmedItem = item?.trim?.()
    if (!trimmedItem) {
      return NextResponse.json({ error: "Item is required" }, { status: 400 })
    }

    const normalizedItem = normalizeIngredient(trimmedItem)

    const { data: existingItems, error: existingError } = await supabaseAdmin
      .from("pantry_items")
      .select("id, item")

    if (existingError) throw existingError

    const duplicate = existingItems?.some((existing) => ingredientsMatch(existing.item, trimmedItem))
    if (duplicate) {
      return NextResponse.json({ error: "Item already exists" }, { status: 400 })
    }

    const { data: newItem, error: insertError } = await supabaseAdmin
      .from("pantry_items")
      .insert({
        item: normalizedItem,
      })
      .select()
      .single()

    if (insertError) throw insertError

    return NextResponse.json({ data: newItem })
  } catch (error) {
    console.error("[v0] Error adding pantry item:", error)
    return NextResponse.json({ error: "Failed to add pantry item" }, { status: 500 })
  }
}
