import { supabaseAdmin } from "@/lib/supabase/server"
import { NextResponse } from "next/server"
import { z } from "zod"

const bodySchema = z.object({ status: z.enum(["preferred", "allowed", "blocked"]) })

// Mark a product as preferred, allowed or blocked for an ingredient.
// Only one product per ingredient can be preferred.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const parsed = bodySchema.safeParse(await req.json())
    if (!parsed.success) return NextResponse.json({ error: "Invalid status" }, { status: 400 })

    if (parsed.data.status === "preferred") {
      const { data: link, error } = await supabaseAdmin.from("ingredient_product_links").select("ingredient_key").eq("id", id).single()
      if (error) throw error
      const { error: resetError } = await supabaseAdmin
        .from("ingredient_product_links")
        .update({ status: "allowed" })
        .eq("ingredient_key", (link as any).ingredient_key)
        .eq("status", "preferred")
      if (resetError) throw resetError
    }

    const { data, error } = await supabaseAdmin
      .from("ingredient_product_links")
      .update({ status: parsed.data.status })
      .eq("id", id)
      .select()
      .single()
    if (error) throw error
    return NextResponse.json({ data })
  } catch (error) {
    console.error("[ocado] Error updating link:", error)
    return NextResponse.json({ error: "Failed to update product choice" }, { status: 500 })
  }
}

// Unlink a product from an ingredient (the product itself is kept)
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const { error } = await supabaseAdmin.from("ingredient_product_links").delete().eq("id", id)
    if (error) throw error
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[ocado] Error removing link:", error)
    return NextResponse.json({ error: "Failed to remove product" }, { status: 500 })
  }
}
