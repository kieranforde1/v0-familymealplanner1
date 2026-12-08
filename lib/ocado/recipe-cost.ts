// What a recipe costs to make, from the Ocado products saved for its ingredients.
// Ingredients are costed pro rata (the share of the pack the recipe uses), not by whole packs.

import { aggregateNeeds } from "@/lib/shopping/aggregate"
import { convertQuantity } from "@/lib/utils/quantity"
import type { LinkedProduct } from "./plan"

export interface RecipeCost {
  totalPence: number
  perPortionPence: number
  // Ingredients with a price, and how many the recipe has
  priced: number
  ingredients: number
}

interface CostableRecipe {
  name: string
  servings?: number | null
  ingredients: { item: string; amount: string; category: string }[]
}

/** Lowest price of one unit of `unit` among the usable products (preferred ones first). */
export function unitPriceFor(key: string, unit: "g" | "ml" | "each", products: LinkedProduct[]): number | null {
  const usable = products.filter((p) => p.status !== "blocked" && p.available !== false && p.price_pence > 0)
  const preferred = usable.filter((p) => p.status === "preferred")
  let best: number | null = null
  for (const p of preferred.length ? preferred : usable) {
    const pack = convertQuantity({ qty: Number(p.pack_qty), unit: p.pack_unit }, unit, key)
    if (!pack || pack.qty <= 0) continue
    const price = p.price_pence / pack.qty
    if (best === null || price < best) best = price
  }
  return best
}

export function recipeCost(recipe: CostableRecipe, productsByKey: Map<string, LinkedProduct[]>): RecipeCost {
  const needs = aggregateNeeds([recipe as any], [], {})
  let total = 0
  let priced = 0
  for (const need of needs) {
    if (!need.quantity) continue
    const price = unitPriceFor(need.key, need.quantity.unit, productsByKey.get(need.key) ?? [])
    if (price === null) continue
    total += price * need.quantity.qty
    priced++
  }
  const servings = recipe.servings && recipe.servings > 0 ? recipe.servings : 4
  return { totalPence: Math.round(total), perPortionPence: Math.round(total / servings), priced, ingredients: needs.length }
}
