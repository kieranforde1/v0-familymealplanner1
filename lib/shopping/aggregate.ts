// Builds the week's list of what to buy from a set of recipes: one entry per
// ingredient, with amounts from different recipes added together.

import { normalizeIngredient, pantryItemMatchesIngredient } from "../utils/ingredient-matcher"
import {
  addQuantities,
  convertQuantity,
  countUnitFromName,
  formatQuantity,
  parseQuantity,
  scaleQuantity,
  type Quantity,
} from "../utils/quantity"

export interface AggregateRecipe {
  name: string
  servings?: number | null
  ingredients: { item: string; amount: string; category: string }[]
}

export interface Need {
  // Canonical ingredient name, used to match products. Lower case.
  key: string
  // What to show: the first way a recipe wrote it.
  name: string
  category: string
  // The total, or null if no recipe gave a usable amount ("to taste").
  quantity: Quantity | null
  // Amounts that couldn't be added into `quantity` ("to taste", or "1 bunch" next to "30 g").
  extras: string[]
  recipes: string[]
  inPantry: boolean
  // "550 g + to taste"
  display: string
}

// Things sold both fresh and as a dried spice or herb. "Ground ginger" must not
// end up on the same line as fresh ginger.
const ALSO_SOLD_FRESH = new Set([
  "ginger", "cilantro", "coriander", "chilli", "chili", "garlic", "parsley", "oregano", "thyme",
  "basil", "rosemary", "mint", "dill", "sage", "onion", "tomato", "mushroom", "chive",
])

// "chicken breast, boneless and skinless" → "chicken breast";
// "garam masala (marinade)" → "garam masala"; "ginger powder" → "ground ginger"
export function ingredientKey(item: string): string {
  const cleaned = item
    .replace(/\([^)]*\)/g, " ")
    .split(",")[0]
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    // Words that describe quality or size, not what to buy
    .replace(/\b(free[- ]range|organic|british|quality|sustainably sourced|ripe|large|medium|small|boneless|skinless|skin[- ]on|good)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim()

  const dried = cleaned.match(/^(ground|dried)\s+(.+)$/) ?? cleaned.match(/^(.+?)\s+(powder)$/)
  if (dried) {
    const [prefix, rest] = dried[2] === "powder" ? ["ground", dried[1]] : [dried[1], dried[2]]
    const base = normalizeIngredient(rest)
    if (ALSO_SOLD_FRESH.has(base)) return `${prefix} ${base}`
  }
  return normalizeIngredient(cleaned)
}

function mostCommon(values: string[]): string {
  const counts = new Map<string, number>()
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1)
  let best = values[0]
  let bestCount = 0
  for (const [v, c] of counts) {
    if (c > bestCount) {
      best = v
      bestCount = c
    }
  }
  return best
}

interface Bucket {
  key: string
  name: string
  categories: string[]
  quantities: Quantity[]
  extras: string[]
  recipes: string[]
}

// Add the quantities together. Things that can't be added directly (grams and
// counts) are converted to the unit of the biggest mass/volume part where the
// per-item weight is known; anything left over goes to `extras`.
function combine(key: string, quantities: Quantity[]): { total: Quantity | null; leftovers: Quantity[] } {
  if (quantities.length === 0) return { total: null, leftovers: [] }

  const groups: Quantity[] = []
  for (const q of quantities) {
    let merged = false
    for (let i = 0; i < groups.length; i++) {
      const sum = addQuantities(groups[i], q)
      if (sum) {
        groups[i] = sum
        merged = true
        break
      }
    }
    if (!merged) groups.push(q)
  }
  if (groups.length === 1) return { total: groups[0], leftovers: [] }

  // Prefer a mass or volume total; fall back to the first group
  const anchor = groups.find((g) => g.unit !== "each") ?? groups[0]
  let total: Quantity = anchor
  const leftovers: Quantity[] = []
  for (const g of groups) {
    if (g === anchor) continue
    const converted = convertQuantity(g, anchor.unit, key)
    const sum = converted ? addQuantities(total, converted) : null
    if (sum) total = { ...sum, approx: true }
    else leftovers.push(g)
  }
  return { total, leftovers }
}

/**
 * @param recipes   recipes in the plan
 * @param pantry    names of pantry items (things already in the house)
 * @param portions  optional: portions wanted per recipe name; amounts scale from each recipe's own servings
 */
export function aggregateNeeds(
  recipes: AggregateRecipe[],
  pantry: string[] = [],
  portions: Record<string, number> = {},
): Need[] {
  const buckets = new Map<string, Bucket>()

  for (const recipe of recipes) {
    const base = recipe.servings && recipe.servings > 0 ? recipe.servings : 4
    const factor = portions[recipe.name] ? portions[recipe.name] / base : 1

    for (const ing of recipe.ingredients ?? []) {
      if (!ing?.item) continue
      const key = ingredientKey(ing.item)
      if (!key) continue

      let bucket = buckets.get(key)
      if (!bucket) {
        bucket = { key, name: ing.item.trim(), categories: [], quantities: [], extras: [], recipes: [] }
        buckets.set(key, bucket)
      }
      bucket.categories.push(ing.category || "other")
      if (!bucket.recipes.includes(recipe.name)) bucket.recipes.push(recipe.name)

      let q = parseQuantity(ing.amount)
      if (q && q.unit === "each" && (q.countUnit ?? "each") === "each") {
        // "3" garlic cloves → 3 cloves
        const fromName = countUnitFromName(ing.item)
        if (fromName) q = { ...q, countUnit: fromName }
      }
      if (q) bucket.quantities.push(factor === 1 ? q : scaleQuantity(q, factor))
      else if (ing.amount?.trim()) bucket.extras.push(ing.amount.trim())
    }
  }

  const needs: Need[] = []
  for (const b of buckets.values()) {
    const { total, leftovers } = combine(b.key, b.quantities)
    const extras = [...leftovers.map(formatQuantity), ...Array.from(new Set(b.extras))]
    const parts = [total ? formatQuantity(total) : null, ...extras].filter(Boolean) as string[]
    needs.push({
      key: b.key,
      name: b.name,
      category: mostCommon(b.categories),
      quantity: total,
      extras,
      recipes: b.recipes,
      inPantry: pantry.some((p) => pantryItemMatchesIngredient(p, b.name)),
      display: parts.length ? `${total?.approx ? "≈ " : ""}${parts.join(" + ")}` : "",
    })
  }
  return needs
}
