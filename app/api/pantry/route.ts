import { supabaseAdmin } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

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

    const normalizedItem = item.trim().toLowerCase()

    const { count, error: countError } = await supabaseAdmin
      .from("pantry_items")
      .select("id", { count: "exact", head: true })
      .ilike("item", normalizedItem)

    if (countError) throw countError

    if (count && count > 0) {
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
