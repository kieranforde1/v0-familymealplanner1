import { NextResponse } from "next/server"
import { z } from "zod"
import { supabaseAdmin } from "@/lib/supabase/server"

const schema = z.object({
  status: z.enum(["in_stock", "used", "binned"]).optional(),
  quantity: z.number().min(0).max(1000).optional(),
  use_by: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  frozen: z.boolean().optional(),
})

// Frozen food keeps for about three months
const FROZEN_DAYS = 90

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  const update: Record<string, unknown> = { ...parsed.data, edited: true }
  if (parsed.data.status && parsed.data.status !== "in_stock") update.finished_at = new Date().toISOString()
  if (parsed.data.status === "in_stock") update.finished_at = null
  if (parsed.data.frozen === true && parsed.data.use_by === undefined) {
    const d = new Date()
    d.setDate(d.getDate() + FROZEN_DAYS)
    update.use_by = d.toISOString().slice(0, 10)
  }
  if (parsed.data.frozen === true) update.frozen_on = new Date().toISOString().slice(0, 10)
  if (parsed.data.frozen === false) update.frozen_on = null
  const { data, error } = await supabaseAdmin.from("stock_items").update(update).eq("id", id).select().single()
  if (error) {
    console.error("Failed to update stock item:", error)
    return NextResponse.json({ error: "Failed to update stock item" }, { status: 500 })
  }
  return NextResponse.json({ data })
}
