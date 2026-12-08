// Loads orders, product profiles and waste for the spending page. Server only.

import { supabaseAdmin } from "@/lib/supabase/server"
import { buildInsights, type InsightProfile, type Insights } from "./insights"
import { ukDate } from "./parse-email"

export async function loadInsights(): Promise<Insights> {
  const today = ukDate(new Date().toISOString())
  const since = new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10)
  const twelveWeeks = new Date(Date.now() - 84 * 86400000).toISOString()
  const [{ data: orders, error }, { data: profiles, error: pError }, { data: binned, error: bError }] = await Promise.all([
    supabaseAdmin
      .from("ocado_orders")
      .select(
        "delivery_date, total_pence, final_total_pence, ocado_order_lines ( product_name, quantity, price_pence ), ocado_order_returns ( product_name, quantity, unit_price_pence )",
      )
      // Orders with no delivery email still count once their day has passed
      .in("status", ["delivered", "ordered"])
      .gte("delivery_date", since)
      .lte("delivery_date", today),
    supabaseAdmin.from("product_profiles").select("product_name, ingredient_key, category, pack_qty, pack_unit, brand, own_label"),
    supabaseAdmin.from("stock_items").select("product_name, quantity").eq("status", "binned").gte("finished_at", twelveWeeks),
  ])
  if (error) throw error
  if (pError) throw pError
  if (bError) throw bError
  return buildInsights(
    (orders ?? []).map((o) => ({
      delivery_date: o.delivery_date,
      total_pence: o.total_pence,
      final_total_pence: o.final_total_pence,
      lines: o.ocado_order_lines,
      returns: o.ocado_order_returns,
    })),
    new Map((profiles ?? []).map((p) => [p.product_name, { ...p, pack_qty: p.pack_qty != null ? Number(p.pack_qty) : null } as InsightProfile])),
    (binned ?? []).map((b) => ({ product_name: b.product_name, quantity: Number(b.quantity) })),
    today,
  )
}
