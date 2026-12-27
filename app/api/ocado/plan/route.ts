import type { Json } from "@/lib/supabase/database.types"
import { loadLinkedProducts, loadNeeds, loadSettings, loadWeeklyUsage } from "@/lib/ocado/db"
import { buildPlan, carryOverChoices, planTotal, type PlanItem } from "@/lib/ocado/plan"
import { supabaseAdmin } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

// The newest basket, or ?id=
export async function GET(req: Request) {
  try {
    const id = new URL(req.url).searchParams.get("id")
    let query = supabaseAdmin.from("basket_runs").select("*").order("created_at", { ascending: false }).limit(1)
    if (id) query = query.eq("id", id)
    const { data, error } = await query
    if (error) throw error
    const run = (data as any[])?.[0]
    if (!run) return NextResponse.json({ error: "No basket yet" }, { status: 404 })
    return NextResponse.json({ data: run })
  } catch (error) {
    console.error("[ocado] Error loading basket:", error)
    return NextResponse.json({ error: "Failed to load basket" }, { status: 500 })
  }
}

// Works out the basket for a shopping list: { listId?, runId? }
// With runId, that draft is recalculated in place (keeping the user's skips and
// hand-picked products); otherwise a new draft is saved.
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}))
    const { list, needs } = await loadNeeds(body?.listId)
    if (!list) return NextResponse.json({ error: "Shopping list not found" }, { status: 404 })

    const [products, settings, usage] = await Promise.all([
      loadLinkedProducts(needs.map((n) => n.key)),
      loadSettings(),
      loadWeeklyUsage(list.id),
    ])
    let items = buildPlan(needs, products, settings, usage)

    let previous: { id: string; items: PlanItem[] } | null = null
    if (typeof body?.runId === "string") {
      const { data: run, error } = await supabaseAdmin.from("basket_runs").select("id, items, status").eq("id", body.runId).maybeSingle()
      if (error) throw error
      // Recalculating would make it a draft again, so it could be marked as bought (and change the pantry) twice
      if (run?.status === "bought") return NextResponse.json({ error: "Already marked as bought" }, { status: 409 })
      previous = run as any
    }
    if (previous) items = carryOverChoices(items, previous.items ?? [])

    const row = { shopping_list_id: list.id, items: items as unknown as NonNullable<Json>, total_pence: planTotal(items), updated_at: new Date().toISOString() }
    const { data, error } = previous
      ? await supabaseAdmin.from("basket_runs").update({ ...row, status: "draft" }).eq("id", previous.id).select().single()
      : await supabaseAdmin.from("basket_runs").insert({ ...row, status: "draft" }).select().single()
    if (error) throw error
    return NextResponse.json({ data: { ...(data as object), list } })
  } catch (error) {
    console.error("[ocado] Error building basket:", error)
    return NextResponse.json({ error: "Failed to build basket" }, { status: 500 })
  }
}
