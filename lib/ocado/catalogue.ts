// Every Ocado product the app knows a price for: products saved for ingredients, and
// products bought in past orders (priced at what was last paid). Server only.

import { supabaseAdmin } from "@/lib/supabase/server"
import { selectAll } from "@/lib/supabase/paged"
import type { BaseUnit } from "@/lib/utils/quantity"
import { parsePackSize } from "./pack-size"
import type { Candidate } from "./select-product"

export interface CatalogueProduct {
  id: string
  name: string
  pricePence: number
  // Null when the pack size isn't known
  packQty: number | null
  packUnit: BaseUnit | null
  multibuy: { count: number; pricePence: number } | null
  ingredientKey: string | null
  category: string | null
  // Times bought in the last 26 weeks, and the usual quantity
  timesBought: number
  usualQuantity: number | null
  lastBought: string | null
  url: string | null
}

const HISTORY_DAYS = 182

export async function loadCatalogue(): Promise<CatalogueProduct[]> {
  const since = new Date(Date.now() - HISTORY_DAYS * 86400000).toISOString().slice(0, 10)
  const [{ data: saved, error }, { data: links, error: lError }, { data: orders, error: oError }, profiles] =
    await Promise.all([
      supabaseAdmin.from("ocado_products").select("*").eq("available", true),
      supabaseAdmin.from("ingredient_product_links").select("product_id, ingredient_key, status").neq("status", "blocked"),
      supabaseAdmin
        .from("ocado_orders")
        .select("delivery_date, ocado_order_lines ( product_name, quantity, price_pence )")
        // Shop receipts name things the shop's way, which won't match Ocado's products
        .eq("store", "Ocado")
        .in("status", ["delivered", "ordered"])
        .lte("delivery_date", new Date().toISOString().slice(0, 10))
        .gte("delivery_date", since)
        .order("delivery_date", { ascending: true }),
      selectAll((from, to) =>
        supabaseAdmin.from("product_profiles").select("product_name, ingredient_key, category, pack_qty, pack_unit").order("product_name").range(from, to),
      ),
    ])
  if (error) throw error
  if (lError) throw lError
  if (oError) throw oError

  const profileByName = new Map(profiles.map((p) => [p.product_name.toLowerCase(), p]))
  const keyByProduct = new Map((links ?? []).map((l) => [l.product_id, l.ingredient_key]))

  // What was paid per item, latest first wins; how often it was bought
  const history = new Map<string, { name: string; unit: number; times: number; quantities: number[]; last: string }>()
  for (const o of orders ?? []) {
    for (const l of o.ocado_order_lines) {
      if (l.quantity <= 0 || l.price_pence <= 0) continue
      const k = l.product_name.toLowerCase()
      const h = history.get(k) ?? { name: l.product_name, unit: 0, times: 0, quantities: [], last: o.delivery_date }
      h.unit = l.price_pence / l.quantity
      h.times += 1
      h.quantities.push(l.quantity)
      h.last = o.delivery_date
      history.set(k, h)
    }
  }
  const usual = (q: number[]) => (q.length ? Math.round(q.reduce((a, b) => a + b, 0) / q.length) : null)

  const out: CatalogueProduct[] = []
  const seen = new Set<string>()
  for (const p of saved ?? []) {
    const k = p.name.toLowerCase()
    const h = history.get(k)
    const profile = profileByName.get(k)
    seen.add(k)
    out.push({
      id: p.id,
      name: p.name,
      pricePence: p.price_pence,
      packQty: Number(p.pack_qty),
      packUnit: p.pack_unit as BaseUnit,
      multibuy: p.multibuy_count && p.multibuy_price_pence ? { count: p.multibuy_count, pricePence: p.multibuy_price_pence } : null,
      ingredientKey: keyByProduct.get(p.id) ?? profile?.ingredient_key ?? null,
      category: profile?.category ?? null,
      timesBought: h?.times ?? 0,
      usualQuantity: h ? usual(h.quantities) : null,
      lastBought: h?.last ?? null,
      url: p.url,
    })
  }
  for (const [k, h] of history) {
    if (seen.has(k)) continue
    const profile = profileByName.get(k)
    // Until a product is profiled, its name usually says the size ("... 500g")
    const fromName = profile?.pack_qty != null ? null : parsePackSize(h.name)
    out.push({
      id: `h:${h.name}`,
      name: h.name,
      pricePence: Math.round(h.unit),
      packQty: profile?.pack_qty != null ? Number(profile.pack_qty) : (fromName?.qty ?? null),
      packUnit: profile?.pack_qty != null ? ((profile.pack_unit as BaseUnit) ?? null) : (fromName?.unit ?? null),
      multibuy: null,
      ingredientKey: profile?.ingredient_key ?? null,
      category: profile?.category ?? null,
      timesBought: h.times,
      usualQuantity: usual(h.quantities),
      lastBought: h.last,
      url: null,
    })
  }
  return out.sort((a, b) => b.timesBought - a.timesBought || a.name.localeCompare(b.name))
}

/** A catalogue product as a selection candidate. Unknown pack sizes count as one item. */
export function catalogueCandidate(p: CatalogueProduct): Candidate {
  return {
    id: p.id,
    name: p.name,
    pricePence: p.pricePence,
    packQty: p.packQty ?? 1,
    packUnit: p.packUnit ?? "each",
    multibuy: p.multibuy,
  }
}

/** One line per product for Claude: number, name, pack, price, how often bought */
export function catalogueForPrompt(products: CatalogueProduct[]): string {
  return products
    .map((p, i) => {
      const pack = p.packQty && p.packUnit ? `${p.packQty}${p.packUnit === "each" ? " each" : p.packUnit}` : "pack size unknown"
      const bought = p.timesBought ? `, bought ${p.timesBought}× (usually ${p.usualQuantity})` : ""
      return `${i}. ${p.name} | ${pack} | £${(p.pricePence / 100).toFixed(2)}${bought}`
    })
    .join("\n")
}
