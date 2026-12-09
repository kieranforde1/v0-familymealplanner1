// Loads orders, product profiles and waste for the spending page. Server only.

import { supabaseAdmin } from "@/lib/supabase/server"
import { selectAll } from "@/lib/supabase/paged"
import { ingredientKey } from "@/lib/shopping/aggregate"
import { buildInsights, planSpend, type InsightOrder, type InsightProfile, type Insights } from "./insights"
import { ukDate } from "./parse-email"

export async function loadInsights(): Promise<Insights> {
  const today = ukDate(new Date().toISOString())
  const since = new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10)
  const twelveWeeks = new Date(Date.now() - 84 * 86400000).toISOString()
  const [{ data: orders, error }, profiles, { data: binned, error: bError }] = await Promise.all([
    supabaseAdmin
      .from("ocado_orders")
      .select(
        "delivery_date, total_pence, final_total_pence, ocado_order_lines ( product_name, quantity, price_pence ), ocado_order_returns ( product_name, quantity, unit_price_pence )",
      )
      // Orders with no delivery email still count once their day has passed
      .in("status", ["delivered", "ordered"])
      .gte("delivery_date", since)
      .lte("delivery_date", today),
    selectAll((from, to) =>
      supabaseAdmin
        .from("product_profiles")
        .select("product_name, ingredient_key, category, pack_qty, pack_unit, brand, own_label")
        .order("product_name")
        .range(from, to),
    ),
    supabaseAdmin.from("stock_items").select("product_name, quantity").eq("status", "binned").gte("finished_at", twelveWeeks),
  ])
  if (error) throw error
  if (bError) throw bError
  const insightOrders: InsightOrder[] = (orders ?? []).map((o) => ({
    delivery_date: o.delivery_date,
    total_pence: o.total_pence,
    final_total_pence: o.final_total_pence,
    lines: o.ocado_order_lines,
    returns: o.ocado_order_returns,
  }))
  const profileMap = new Map(
    profiles.map((p) => [p.product_name, { ...p, ingredient_key: p.ingredient_key ? ingredientKey(p.ingredient_key) : null, pack_qty: p.pack_qty != null ? Number(p.pack_qty) : null } as InsightProfile]),
  )
  const insights = buildInsights(
    insightOrders,
    profileMap,
    (binned ?? []).map((b) => ({ product_name: b.product_name, quantity: Number(b.quantity) })),
    today,
  )
  const recent = insightOrders.filter((o) => o.delivery_date >= addDays(today, -56))
  insights.plan = planSpend(recent, profileMap, await plannedKeys(recent.map((o) => o.delivery_date)))
  return insights
}

function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** For each delivery date: ingredients of the meal plan made in the 10 days before it (the latest one) */
async function plannedKeys(dates: string[]): Promise<Map<string, Set<string>>> {
  const out = new Map<string, Set<string>>()
  if (dates.length === 0) return out
  const earliest = addDays([...dates].sort()[0], -10)
  const { data: lists, error } = await supabaseAdmin
    .from("shopping_lists")
    .select("created_at, shopping_list_recipes ( from_freezer, recipes ( ingredients ( item ) ) )")
    .gte("created_at", `${earliest}T00:00:00Z`)
    .order("created_at", { ascending: false })
  if (error) throw error
  for (const date of dates) {
    const list = (lists ?? []).find((l) => {
      const made = (l.created_at ?? "").slice(0, 10)
      return made <= date && made >= addDays(date, -10)
    })
    if (!list) continue
    const keys = new Set<string>()
    for (const link of (list.shopping_list_recipes ?? []) as any[]) {
      if (link.from_freezer) continue
      for (const i of link.recipes?.ingredients ?? []) keys.add(ingredientKey(i.item))
    }
    out.set(date, keys)
  }
  return out
}
