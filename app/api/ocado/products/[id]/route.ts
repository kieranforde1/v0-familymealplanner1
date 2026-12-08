import { supabaseAdmin } from "@/lib/supabase/server"
import { NextResponse } from "next/server"
import { z } from "zod"

const bodySchema = z.object({
  name: z.string().trim().min(1).max(300).optional(),
  price_pence: z.number().int().positive().optional(),
  pack_qty: z.number().positive().optional(),
  pack_unit: z.enum(["g", "ml", "each"]).optional(),
  multibuy_count: z.number().int().min(2).nullable().optional(),
  multibuy_price_pence: z.number().int().positive().nullable().optional(),
  available: z.boolean().optional(),
})

// Update a product's price, pack size or availability
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const parsed = bodySchema.safeParse(await req.json())
    if (!parsed.success) return NextResponse.json({ error: "Invalid product update" }, { status: 400 })
    const { data, error } = await supabaseAdmin
      .from("ocado_products")
      .update({ ...parsed.data, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select()
      .single()
    if (error) throw error
    return NextResponse.json({ data })
  } catch (error) {
    console.error("[ocado] Error updating product:", error)
    return NextResponse.json({ error: "Failed to update product" }, { status: 500 })
  }
}
