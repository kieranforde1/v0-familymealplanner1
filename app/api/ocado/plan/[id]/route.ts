import { planTotal, type PlanItem } from "@/lib/ocado/plan"
import { supabaseAdmin } from "@/lib/supabase/server"
import { NextResponse } from "next/server"
import { z } from "zod"

const bodySchema = z.object({
  // The whole item list, after the user's changes (skips, hand-picked products)
  items: z.array(z.any()).optional(),
  status: z.enum(["draft", "approved", "pushed"]).optional(), // "bought" goes through /bought
})

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const parsed = bodySchema.safeParse(await req.json())
    if (!parsed.success) return NextResponse.json({ error: "Invalid basket update" }, { status: 400 })

    const { data: current, error: loadError } = await supabaseAdmin
      .from("basket_runs")
      .select("status")
      .eq("id", id)
      .maybeSingle()
    if (loadError) throw loadError
    if (!current) return NextResponse.json({ error: "Basket not found" }, { status: 404 })
    if (current.status === "bought") {
      return NextResponse.json({ error: "Already marked as bought" }, { status: 409 })
    }

    const update: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (parsed.data.items) {
      update.items = parsed.data.items
      update.total_pence = planTotal(parsed.data.items as PlanItem[])
    }
    if (parsed.data.status) update.status = parsed.data.status

    const { data, error } = await supabaseAdmin
      .from("basket_runs")
      .update(update)
      .eq("id", id)
      .neq("status", "bought")
      .select()
      .single()
    if (error) throw error
    return NextResponse.json({ data })
  } catch (error) {
    console.error("[ocado] Error updating basket:", error)
    return NextResponse.json({ error: "Failed to update basket" }, { status: 500 })
  }
}
