import { supabaseAdmin } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: itemId } = await params

    const { error: deleteError } = await supabaseAdmin.from("pantry_items").delete().eq("id", itemId)

    if (deleteError) throw deleteError

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[v0] Error deleting pantry item:", error)
    return NextResponse.json({ error: "Failed to delete pantry item" }, { status: 500 })
  }
}
