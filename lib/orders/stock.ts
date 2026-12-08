// Stock in the house: listing it, and taking off what a cooked recipe used. Server only.

import { supabaseAdmin } from "@/lib/supabase/server"
import { aggregateNeeds, ingredientKey, type PantryStock } from "@/lib/shopping/aggregate"
import { convertQuantity } from "@/lib/utils/quantity"
import { ukDate } from "./parse-email"

export interface StockItem {
  id: string
  product_name: string
  ingredient_key: string | null
  quantity: number
  arrived_on: string
  use_by: string | null
  storage: string
  frozen: boolean
  status: string
  category: string | null
  pack_qty: number | null
  pack_unit: "g" | "ml" | "each" | null
}

export async function loadStock(): Promise<StockItem[]> {
  const { data, error } = await supabaseAdmin
    .from("stock_items")
    .select("id, product_name, ingredient_key, quantity, arrived_on, use_by, storage, frozen, status")
    .eq("status", "in_stock")
    .order("use_by", { ascending: true, nullsFirst: false })
  if (error) throw error
  const names = Array.from(new Set((data ?? []).map((s) => s.product_name)))
  const { data: profiles, error: pError } = names.length
    ? await supabaseAdmin.from("product_profiles").select("product_name, category, pack_qty, pack_unit").in("product_name", names)
    : { data: [], error: null }
  if (pError) throw pError
  const byName = new Map((profiles ?? []).map((p) => [p.product_name, p]))
  return (data ?? []).map((s) => {
    const p = byName.get(s.product_name)
    return {
      ...s,
      quantity: Number(s.quantity),
      category: p?.category ?? null,
      pack_qty: p?.pack_qty != null ? Number(p.pack_qty) : null,
      pack_unit: (p?.pack_unit as StockItem["pack_unit"]) ?? null,
    }
  })
}

/**
 * Stock as pantry entries for the basket, so it only buys what isn't already in the house.
 * Food that will be past its use-by within `freshDays` isn't counted.
 */
export function stockAsPantry(stock: StockItem[], today = ukDate(new Date().toISOString()), freshDays = 3): PantryStock[] {
  const cutoff = new Date(`${today}T12:00:00Z`)
  cutoff.setUTCDate(cutoff.getUTCDate() + freshDays)
  const limit = cutoff.toISOString().slice(0, 10)
  // One entry per ingredient: amounts added up when they can be, otherwise "some, amount unknown"
  const byKey = new Map<string, PantryStock>()
  for (const s of stock) {
    if (!s.ingredient_key || s.quantity <= 0) continue
    if (!s.frozen && s.use_by && s.use_by < limit) continue
    const qty = s.pack_qty && s.pack_unit ? s.pack_qty * s.quantity : null
    const unit = s.pack_qty && s.pack_unit ? s.pack_unit : null
    const prev = byKey.get(s.ingredient_key)
    if (!prev) byKey.set(s.ingredient_key, { item: s.ingredient_key, qty, unit })
    else if (prev.qty != null && qty != null && prev.unit === unit) prev.qty += qty
    else byKey.set(s.ingredient_key, { item: s.ingredient_key, qty: null, unit: null })
  }
  return Array.from(byKey.values())
}

/** Packs of `item` used by `need`, or null when they can't be compared */
export function packsUsed(
  need: { qty: number; unit: "g" | "ml" | "each" },
  item: Pick<StockItem, "pack_qty" | "pack_unit" | "ingredient_key">,
): number | null {
  if (!item.pack_qty || !item.pack_unit) return null
  const asPack = convertQuantity(need, item.pack_unit, item.ingredient_key ?? "")
  return asPack ? asPack.qty / item.pack_qty : null
}

/** Takes what a recipe used out of stock, earliest use-by first. Returns the items changed. */
export async function useStockForRecipe(
  recipe: { name: string; servings?: number | null; ingredients: { item: string; amount: string; category: string }[] },
  portions: number | null,
): Promise<string[]> {
  const stock = await loadStock()
  const needs = aggregateNeeds([recipe as any], [], portions ? { [recipe.name]: portions } : {})
  const changed: string[] = []
  const now = new Date().toISOString()
  for (const need of needs) {
    const items = stock.filter((s) => s.ingredient_key && ingredientKey(s.ingredient_key) === need.key && s.quantity > 0)
    if (items.length === 0) continue
    // Unknown amounts: a fresh item is usually used up by the recipe, a cupboard one isn't
    let remaining: number | null = need.quantity ? need.quantity.qty : null
    for (const item of items) {
      let used: number
      if (remaining === null || !need.quantity) {
        if (item.storage === "cupboard") break
        used = item.quantity
      } else {
        const packs = packsUsed({ qty: remaining, unit: need.quantity.unit }, item)
        if (packs === null) {
          if (item.storage === "cupboard") break
          used = Math.min(1, item.quantity)
          remaining = 0
        } else {
          used = Math.min(packs, item.quantity)
          remaining = Math.max(0, remaining - (used / packs) * remaining)
        }
      }
      const left = Math.round((item.quantity - used) * 100) / 100
      const { error } = await supabaseAdmin
        .from("stock_items")
        .update(left <= 0.05 ? { quantity: 0, status: "used", finished_at: now, edited: true } : { quantity: left, edited: true })
        .eq("id", item.id)
      if (error) throw error
      item.quantity = Math.max(0, left)
      changed.push(item.product_name)
      if (remaining !== null && remaining <= 0) break
    }
  }
  return changed
}
