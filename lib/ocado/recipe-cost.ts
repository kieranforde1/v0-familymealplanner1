// What a recipe costs to make, from the Ocado products saved for its ingredients, or
// failing those, what was paid for them in past orders.
// Ingredients are costed pro rata (the share of the pack the recipe uses), not by whole packs.

import { aggregateNeeds } from "@/lib/shopping/aggregate"
import { convertQuantity, type Quantity } from "@/lib/utils/quantity"
import { categorizeIngredient } from "@/lib/utils/categorize"
import type { LinkedProduct } from "./plan"
import type { CatalogueProduct } from "./catalogue"

export interface RecipeCost {
  totalPence: number
  perPortionPence: number
  // Ingredients with a price, and how many the recipe has
  priced: number
  ingredients: number
  // Every meat and fish ingredient has a price. Without it the cost is too low to mean much.
  mainPriced: boolean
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

/**
 * Cheapest cost of `amount` from the usable products (preferred ones first), pro rata.
 * The amount is converted to each pack's unit, so "3 cloves" against a pack of 4 bulbs
 * costs 3 cloves' worth, not 3 bulbs.
 */
export function costOf(key: string, amount: Quantity, products: LinkedProduct[]): number | null {
  const usable = products.filter((p) => p.status !== "blocked" && p.available !== false && p.price_pence > 0)
  const preferred = usable.filter((p) => p.status === "preferred")
  let best: number | null = null
  for (const p of preferred.length ? preferred : usable) {
    if (!(Number(p.pack_qty) > 0)) continue
    const inPack = convertQuantity(amount, p.pack_unit, key)
    if (!inPack) continue
    const cost = (p.price_pence * inPack.qty) / Number(p.pack_qty)
    if (best === null || cost < best) best = cost
  }
  return best
}

// Words that only narrow down what kind: with no product for "red bell pepper" or
// "cumberland sausage", the price of "bell pepper" or "sausage" is close enough
const KIND = /^(red|green|yellow|orange|pork|cumberland|lincolnshire|herby|italian|lean|thick|mild|mature|strong|baby|large|small) /

/** Products for the key, or failing that for the key without its leading kind words. */
export function productsFor(key: string, productsByKey: Map<string, LinkedProduct[]>): LinkedProduct[] {
  let k = key
  for (;;) {
    const found = productsByKey.get(k)
    if (found?.length) return found
    if (!KIND.test(k)) return []
    k = k.replace(KIND, "")
  }
}

export function recipeCost(recipe: CostableRecipe, productsByKey: Map<string, LinkedProduct[]>): RecipeCost {
  const needs = aggregateNeeds([recipe as any], [], {})
  let total = 0
  let priced = 0
  let mainPriced = true
  for (const need of needs) {
    const cost = need.quantity ? costOf(need.key, need.quantity, productsFor(need.key, productsByKey)) : null
    if (cost === null) {
      // Frozen fish is often filed under "freezer", so ask the categoriser too
      if (need.category === "meat" || categorizeIngredient(need.key) === "meat") mainPriced = false
      continue
    }
    total += cost
    priced++
  }
  const servings = recipe.servings && recipe.servings > 0 ? recipe.servings : 4
  return { totalPence: Math.round(total), perPortionPence: Math.round(total / servings), priced, ingredients: needs.length, mainPriced }
}

/**
 * Adds products bought in past orders (priced at what was last paid) for ingredients
 * with no saved product. Saved products win, so a choice made in the basket isn't overridden.
 */
export function withOrderHistory(saved: Map<string, LinkedProduct[]>, catalogue: CatalogueProduct[]): Map<string, LinkedProduct[]> {
  const out = new Map(saved)
  const bought = new Map<string, LinkedProduct[]>()
  for (const c of catalogue) {
    if (!c.id.startsWith("h:") || !c.ingredientKey || !c.packQty || !c.packUnit || c.pricePence <= 0) continue
    if (saved.get(c.ingredientKey)?.length) continue
    const product: LinkedProduct = {
      id: c.id,
      link_id: c.id,
      status: "allowed",
      sku: null,
      name: c.name,
      url: null,
      pack_qty: c.packQty,
      pack_unit: c.packUnit,
      price_pence: c.pricePence,
      multibuy_count: null,
      multibuy_price_pence: null,
      available: true,
    }
    bought.set(c.ingredientKey, [...(bought.get(c.ingredientKey) ?? []), product])
  }
  for (const [key, products] of bought) out.set(key, products)
  return out
}
