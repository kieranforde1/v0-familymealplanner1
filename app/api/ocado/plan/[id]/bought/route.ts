import { pantryChanges, type PlanItem } from "@/lib/ocado/plan"
import { shelfLifeFor } from "@/lib/ocado/select-product"
import { supabaseAdmin } from "@/lib/supabase/server"
import { ingredientKey } from "@/lib/shopping/aggregate"
import { convertQuantity, type BaseUnit } from "@/lib/utils/quantity"
import { NextResponse } from "next/server"

// Marks a basket as bought. Leftovers of things that keep go into the pantry
// with their amounts, and what the week's recipes take from the pantry is
// subtracted (an item that runs out is removed).
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const { data: existingRun, error: loadError } = await supabaseAdmin
      .from("basket_runs")
      .select("id, items, status")
      .eq("id", id)
      .maybeSingle()
    if (loadError) throw loadError
    if (!existingRun) return NextResponse.json({ error: "Basket not found" }, { status: 404 })
    if (existingRun.status === "bought") return NextResponse.json({ error: "Already marked as bought" }, { status: 409 })

    // Claim "bought" atomically up front so concurrent clicks cannot double-apply pantry changes
    const prevStatus = existingRun.status
    const { data: run, error: claimError } = await supabaseAdmin
      .from("basket_runs")
      .update({ status: "bought", updated_at: new Date().toISOString() })
      .eq("id", id)
      .neq("status", "bought")
      .select("id, items")
      .maybeSingle()
    if (claimError) throw claimError
    if (!run) return NextResponse.json({ error: "Already marked as bought" }, { status: 409 })

    const insertedIds: string[] = []
    const updatedPrev: { id: string; qty: number | null; unit: string | null }[] = []
    const deletedPrev: { id: string; item: string; qty: number | null; unit: string | null }[] = []

    try {
      // When Ocado deliveries are tracked as stock, the leftovers arrive there; adding them to
      // the pantry as well would count them twice
      const since = new Date(Date.now() - 21 * 86400000).toISOString().slice(0, 10)
      const { count: tracked, error: stockError } = await supabaseAdmin
        .from("stock_items")
        .select("id", { count: "exact", head: true })
        .not("order_id", "is", null)
        .gte("arrived_on", since)
      if (stockError) throw stockError
      const changes = pantryChanges(
        ((run as any).items ?? []) as PlanItem[],
        (category) => shelfLifeFor(category) === "long-life",
        !tracked,
      )

      const { data: pantry, error: pantryError } = await supabaseAdmin.from("pantry_items").select("id, item, qty, unit")
      if (pantryError) throw pantryError
      const items = ((pantry as any[]) ?? []).map((p) => ({ ...p, qty: p.qty === null ? null : Number(p.qty) }))

      // Add up changes per ingredient
      const byKey = new Map<string, { name: string; pantryItemId: string | null; unit: BaseUnit; delta: number }>()
      for (const c of changes) {
        const entry = byKey.get(c.ingredientKey) ?? { name: c.name, pantryItemId: c.pantryItemId, unit: c.unit, delta: 0 }
        const converted = c.unit === entry.unit ? c.delta : convertQuantity({ qty: c.delta, unit: c.unit }, entry.unit, c.ingredientKey)?.qty
        if (converted !== undefined) entry.delta += converted
        byKey.set(c.ingredientKey, entry)
      }

      const summary: string[] = []
      for (const [key, change] of byKey) {
        const existing =
          items.find((p) => p.id === change.pantryItemId) ?? items.find((p) => ingredientKey(p.item) === key)
        if (!existing) {
          if (change.delta > 0) {
            const { data: created, error: e } = await supabaseAdmin
              .from("pantry_items")
              .insert({ item: key, qty: change.delta, unit: change.unit })
              .select("id")
              .single()
            if (e) throw e
            insertedIds.push(created.id)
            summary.push(`+ ${key}`)
          }
          continue
        }
        if (existing.qty === null || !existing.unit) continue // amount unknown: leave it as "we have some"
        const current = convertQuantity({ qty: existing.qty, unit: existing.unit }, change.unit, key)?.qty
        if (current === undefined) continue
        const next = current + change.delta
        if (next <= 1e-6) {
          const { error: e } = await supabaseAdmin.from("pantry_items").delete().eq("id", existing.id)
          if (e) throw e
          deletedPrev.push({ id: existing.id, item: existing.item, qty: existing.qty, unit: existing.unit })
          summary.push(`− ${existing.item} (used up)`)
        } else {
          const { error: e } = await supabaseAdmin
            .from("pantry_items")
            .update({ qty: Math.round(next * 10) / 10, unit: change.unit })
            .eq("id", existing.id)
          if (e) throw e
          updatedPrev.push({ id: existing.id, qty: existing.qty, unit: existing.unit })
          summary.push(`${existing.item}: ${Math.round(next)} ${change.unit}`)
        }
      }

      return NextResponse.json({ data: { pantryUpdates: summary } })
    } catch (innerError) {
      // Best-effort rollback so retrying doesn't double-apply partial pantry changes
      if (insertedIds.length) await supabaseAdmin.from("pantry_items").delete().in("id", insertedIds)
      for (const prev of updatedPrev) {
        await supabaseAdmin.from("pantry_items").update({ qty: prev.qty, unit: prev.unit }).eq("id", prev.id)
      }
      if (deletedPrev.length) await supabaseAdmin.from("pantry_items").insert(deletedPrev)
      await supabaseAdmin
        .from("basket_runs")
        .update({ status: prevStatus, updated_at: new Date().toISOString() })
        .eq("id", id)
      throw innerError
    }
  } catch (error) {
    console.error("[ocado] Error marking basket as bought:", error)
    return NextResponse.json({ error: "Failed to mark basket as bought" }, { status: 500 })
  }
}
