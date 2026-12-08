import { supabaseAdmin } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const body = await req.json()
    const { name, shopped, in_cart } = body
    const { id: listId } = await params

    const updateData: any = { updated_at: new Date().toISOString() }
    if (name !== undefined) updateData.name = name
    if (shopped !== undefined) updateData.shopped = shopped
    if (in_cart !== undefined) {
      if (!Array.isArray(in_cart) || in_cart.length > 500 || !in_cart.every((i: unknown) => typeof i === "string" && i.length <= 200)) {
        return NextResponse.json({ error: "in_cart must be a list of item names" }, { status: 400 })
      }
      updateData.in_cart = in_cart
    }

    const { error: updateError } = await supabaseAdmin.from("shopping_lists").update(updateData).eq("id", listId)

    if (updateError) throw updateError

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[v0] Error updating shopping list:", error)
    return NextResponse.json({ error: "Failed to update shopping list" }, { status: 500 })
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: listId } = await params

    const { error: deleteError } = await supabaseAdmin.from("shopping_lists").delete().eq("id", listId)

    if (deleteError) throw deleteError

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[v0] Error deleting shopping list:", error)
    return NextResponse.json({ error: "Failed to delete shopping list" }, { status: 500 })
  }
}
