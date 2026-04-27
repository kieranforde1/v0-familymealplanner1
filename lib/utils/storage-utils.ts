import type { Recipe, PantryItem } from "../types"
import type { ShoppingList } from "../hooks/use-shopping-lists"

export interface AppData {
  recipes: Recipe[]
  pantryItems: PantryItem[]
  shoppingLists: ShoppingList[]
  version: string
}

export async function exportAppData(): Promise<string> {
  try {
    // Fetch all recipes
    const recipesResponse = await fetch("/api/recipes")
    if (!recipesResponse.ok) throw new Error("Failed to fetch recipes")
    const { data: recipes } = await recipesResponse.json()

    // Fetch all pantry items
    const pantryResponse = await fetch("/api/pantry")
    if (!pantryResponse.ok) throw new Error("Failed to fetch pantry items")
    const { data: pantryItems } = await pantryResponse.json()

    // Fetch all shopping lists
    const listsResponse = await fetch("/api/shopping-lists")
    if (!listsResponse.ok) throw new Error("Failed to fetch shopping lists")
    const { data: shoppingLists } = await listsResponse.json()

    // Format shopping lists to include full recipe data
    const formattedShoppingLists = (shoppingLists || []).map((list: any) => {
      const recipesWithUseBy = (list.shopping_list_recipes || []).map((slr: any) => {
        const recipe = recipes?.find((r: any) => r.id === slr.recipe_id)
        return {
          recipe,
          useByDate: slr.use_by_date,
        }
      })

      return {
        id: list.id,
        name: list.name,
        recipes: recipesWithUseBy.filter((r: any) => r.recipe !== undefined),
        shopped: list.shopped,
        created_at: list.created_at,
      }
    })

    const data: AppData = {
      recipes: (recipes || []).map((recipe: any) => ({
        ...recipe,
        instructions: (recipe.instructions || []).sort((a: any, b: any) => a.step_number - b.step_number),
      })),
      pantryItems: pantryItems || [],
      shoppingLists: formattedShoppingLists,
      version: "2.0.0",
    }

    return JSON.stringify(data, null, 2)
  } catch (error) {
    console.error("[v0] Error exporting data:", error)
    throw new Error("Failed to export data from database")
  }
}

export async function downloadAppData() {
  const data = await exportAppData()
  const blob = new Blob([data], { type: "application/json" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = `meal-planner-backup-${new Date().toISOString().split("T")[0]}.json`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function importAppData(jsonData: string): boolean {
  try {
    console.log("[v0] Import functionality is deprecated with Supabase storage")
    console.log("[v0] Data now syncs automatically across devices")

    // Parse to validate format
    const data = JSON.parse(jsonData)

    if (!data.recipes && !data.pantryItems) {
      throw new Error("Invalid data format")
    }

    return false
  } catch (error) {
    console.error("[v0] Error parsing import data:", error)
    return false
  }
}
