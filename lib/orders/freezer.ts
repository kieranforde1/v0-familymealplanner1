// What's in the freezer: what needs eating, what needs defrosting, and what it could go into.
// Pure functions, used by the stock page and weekly planning.

import { ingredientKey } from "@/lib/shopping/aggregate"
import { sameFood } from "@/lib/utils/ingredient-matcher"
import { categorizeIngredient } from "@/lib/utils/categorize"
import type { StockItem } from "./stock"

type FreezerFields = Pick<StockItem, "frozen" | "storage" | "frozen_on" | "arrived_on" | "use_by" | "recipe_id" | "category" | "ingredient_key">

// Food frozen at home (and home-cooked meals) is best eaten within about three months
export const HOME_FROZEN_DAYS = 90
// Bought frozen with no date: after six months it's worth using
export const BOUGHT_FROZEN_DAYS = 180
// How soon before its date freezer food shows under "Use soon"
export const FREEZER_WARN_DAYS = 14

export function inFreezer(item: Pick<StockItem, "frozen" | "storage">): boolean {
  return item.frozen || item.storage === "freezer"
}

function days(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400000)
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** The date freezer food is best eaten by */
export function freezerEatBy(item: FreezerFields): string {
  if (item.use_by) return item.use_by
  const since = item.frozen_on ?? item.arrived_on
  return addDays(since, item.frozen || item.recipe_id ? HOME_FROZEN_DAYS : BOUGHT_FROZEN_DAYS)
}

/** Freezer food that should be eaten soon, with how long it's been in. Null if it's fine. */
export function freezerAttention(item: FreezerFields, today: string): { eatBy: string; monthsIn: number } | null {
  if (!inFreezer(item)) return null
  const eatBy = freezerEatBy(item)
  if (days(today, eatBy) > FREEZER_WARN_DAYS) return null
  return { eatBy, monthsIn: Math.max(0, Math.floor(days(item.frozen_on ?? item.arrived_on, today) / 30)) }
}

/** Frozen meat, fish and home-cooked meals need defrosting; frozen veg and the like cook from frozen */
export function needsDefrost(item: FreezerFields): boolean {
  if (!inFreezer(item)) return false
  if (item.recipe_id || item.category === "meat & fish") return true
  // Added by hand, so there's no product profile: go by the name
  return !item.category && !!item.ingredient_key && categorizeIngredient(item.ingredient_key) === "meat"
}

/** Frozen items a recipe would use that need taking out the night before */
export function defrostFor(
  ingredients: { item: string }[],
  stock: StockItem[],
): StockItem[] {
  const keys = new Set(ingredients.map((i) => ingredientKey(i.item)))
  const seen = new Set<string>()
  return stock.filter((s) => {
    if (!s.ingredient_key || !needsDefrost(s) || s.quantity <= 0) return false
    const key = ingredientKey(s.ingredient_key)
    if (!keys.has(key) || seen.has(key)) return false
    // Not if there's the same thing fresh in the fridge
    if (stock.some((o) => !inFreezer(o) && o.ingredient_key && ingredientKey(o.ingredient_key) === key && o.quantity > 0)) return false
    seen.add(key)
    return true
  })
}

/** Recipes that would use frozen ingredients, the longest-frozen first */
export function freezerSuggestions<R extends { id: string; ingredients: { item: string }[]; rating?: number | null }>(
  stock: StockItem[],
  recipes: R[],
  exclude: Set<string>,
  limit = 3,
): { recipe: R; uses: string[] }[] {
  const frozen = stock
    .filter((s) => inFreezer(s) && s.ingredient_key && !s.recipe_id && s.quantity > 0)
    .sort((a, b) => (a.frozen_on ?? a.arrived_on).localeCompare(b.frozen_on ?? b.arrived_on))
  if (frozen.length === 0) return []
  const order = new Map<string, number>()
  frozen.forEach((s, i) => {
    const key = ingredientKey(s.ingredient_key!)
    if (!order.has(key)) order.set(key, i)
  })
  return recipes
    .filter((r) => !exclude.has(r.id))
    .map((recipe) => {
      const keys = new Set(recipe.ingredients.map((i) => ingredientKey(i.item)))
      const uses = Array.from(order.keys()).filter((k) => keys.has(k))
      const oldest = Math.min(...uses.map((k) => order.get(k)!), Infinity)
      return { recipe, uses, oldest }
    })
    .filter((r) => r.uses.length > 0)
    .sort((a, b) => a.oldest - b.oldest || b.uses.length - a.uses.length || (b.recipe.rating ?? 0) - (a.recipe.rating ?? 0))
    .slice(0, limit)
    .map(({ recipe, uses }) => ({ recipe, uses }))
}

/**
 * Where a delivered product is kept. The receipt says whether it came frozen,
 * so it wins on freezer or not; otherwise the profile knows better (the fruit bowl).
 */
export function stockStorage(receipt: string | null, profile: string): string {
  if (receipt === "freezer") return "freezer"
  if (receipt && profile === "freezer") return receipt
  return profile
}

/**
 * Stock a recipe ingredient (by key) can come out of: exact matches first,
 * then near ones ("chicken" from chicken thighs), each soonest use-by first.
 */
export function stockFor<S extends Pick<StockItem, "ingredient_key" | "quantity" | "use_by">>(key: string, stock: S[]): S[] {
  const have = stock.filter((s) => s.ingredient_key && s.quantity > 0)
  const keyOf = (s: S) => ingredientKey(s.ingredient_key!)
  const bySoonest = (a: S, b: S) => (a.use_by ?? "9999").localeCompare(b.use_by ?? "9999")
  const exact = have.filter((s) => keyOf(s) === key).sort(bySoonest)
  const near = have.filter((s) => keyOf(s) !== key && sameFood(key, keyOf(s))).sort(bySoonest)
  return [...exact, ...near]
}
