// Meal slots a recipe can be planned for.

export const MEAL_SLOTS = ["breakfast", "lunch", "dinner", "dessert", "snack"] as const
export type MealSlot = (typeof MEAL_SLOTS)[number]

export const MEAL_SLOT_LABEL: Record<MealSlot, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  dessert: "Dessert",
  snack: "Snack",
}

/**
 * Portions to shop for: the portions chosen (or the recipe's own servings), times the number of
 * times it's eaten this week (e.g. the same lunch Monday to Friday).
 */
export function plannedPortions(servings: number | null | undefined, portions: number | null | undefined, times = 1): number | undefined {
  if (!portions && times <= 1) return undefined
  return (portions ?? (servings && servings > 0 ? servings : 4)) * Math.max(1, times)
}

/** The slot a recipe goes in when added to a week: its first meal type, else dinner */
export function defaultSlot(recipe: { meal_types?: string[] | null }): MealSlot {
  const first = recipe.meal_types?.find((t): t is MealSlot => (MEAL_SLOTS as readonly string[]).includes(t))
  return first ?? "dinner"
}

/** Known meal types from a request body, or null to leave them as they are */
export function cleanMealTypes(value: unknown): MealSlot[] | null {
  if (!Array.isArray(value)) return null
  const types = value.filter((t): t is MealSlot => (MEAL_SLOTS as readonly string[]).includes(t))
  return types.length ? Array.from(new Set(types)) : null
}
