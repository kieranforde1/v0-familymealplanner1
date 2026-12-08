"use client"

import { useCallback } from "react"
import { useRecipes } from "@/lib/hooks/use-recipes"
import type { Recipe } from "@/lib/types"
import useSWR from "swr"
import { defaultSlot, type MealSlot } from "@/lib/meals"

const REVALIDATE_INTERVAL = 60 * 60 * 1000 // 1 hour in milliseconds

export interface RecipeWithUseBy {
  recipe: Recipe
  useByDate?: string
  // Portions wanted this week; undefined = the recipe's own servings
  portions?: number
  // Which meal it's for, and how many times it's eaten this week
  mealSlot: MealSlot
  times: number
  cookedAt?: string
  // Eaten from a batch in the freezer, so nothing to buy
  fromFreezer?: boolean
}

export interface ShoppingList {
  id: string
  name: string
  recipes: RecipeWithUseBy[]
  shopped: boolean
  // Items ticked as in the cart, shared across devices
  inCart: string[]
  created_at: string
}

async function fetchShoppingLists(recipes: Recipe[]): Promise<ShoppingList[]> {
  const response = await fetch("/api/shopping-lists")
  if (!response.ok) {
    throw new Error("Failed to load shopping lists")
  }
  const { data: lists } = await response.json()

  // Map the data to include full recipe objects
  return (lists || []).map((list: any) => ({
    id: list.id,
    name: list.name,
    shopped: list.shopped,
    inCart: list.in_cart ?? [],
    created_at: list.created_at,
    recipes: (list.shopping_list_recipes || [])
      .map((slr: {
        recipe_id: string
        use_by_date: string | null
        portions: number | null
        meal_slot?: string
        times?: number
        cooked_at?: string | null
        from_freezer?: boolean
      }) => {
        const recipe = recipes.find((r) => r.id === slr.recipe_id)
        if (!recipe) return null
        return {
          recipe,
          useByDate: slr.use_by_date || undefined,
          portions: slr.portions ?? undefined,
          mealSlot: (slr.meal_slot as MealSlot) ?? "dinner",
          times: slr.times ?? 1,
          cookedAt: slr.cooked_at ?? undefined,
          fromFreezer: slr.from_freezer ?? false,
        }
      })
      .filter((r: RecipeWithUseBy | null): r is RecipeWithUseBy => r !== null),
  }))
}

export function useShoppingLists() {
  const { recipes } = useRecipes()

  const {
    data: shoppingLists = [],
    error,
    isLoading,
    mutate,
  } = useSWR<ShoppingList[]>(
    recipes.length > 0 ? "shopping-lists" : null,
    () => fetchShoppingLists(recipes),
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: true,
      refreshInterval: REVALIDATE_INTERVAL,
    },
  )

  const createShoppingList = useCallback(
    async (name = "New Group") => {
      try {
        const response = await fetch("/api/shopping-lists", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name }),
        })

        if (!response.ok) {
          throw new Error("Failed to create shopping list")
        }

        const { data: newList } = await response.json()

        const newShoppingList: ShoppingList = {
          id: newList.id,
          name: newList.name,
          shopped: newList.shopped,
          inCart: [],
          created_at: newList.created_at,
          recipes: [],
        }

        // Optimistic update
        mutate([newShoppingList, ...shoppingLists], false)

        return newShoppingList
      } catch (err) {
        console.error("[v0] Error creating shopping list:", err)
        throw new Error("Failed to create shopping list")
      }
    },
    [shoppingLists, mutate],
  )

  const renameShoppingList = useCallback(
    async (listId: string, newName: string) => {
      try {
        const response = await fetch(`/api/shopping-lists/${listId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: newName }),
        })

        if (!response.ok) {
          throw new Error("Failed to rename shopping list")
        }

        // Optimistic update
        mutate(
          shoppingLists.map((list) => (list.id === listId ? { ...list, name: newName } : list)),
          false,
        )
      } catch (err) {
        console.error("[v0] Error renaming shopping list:", err)
        throw new Error("Failed to rename shopping list")
      }
    },
    [shoppingLists, mutate],
  )

  const addRecipeToList = useCallback(
    async (listId: string, recipeId: string, useByDate?: string, fromFreezer = false) => {
      const recipe = recipes.find((r) => r.id === recipeId)
      if (!recipe) {
        console.error("[v0] Recipe not found:", recipeId)
        return
      }

      try {
        const response = await fetch(`/api/shopping-lists/${listId}/recipes`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ recipe_id: recipeId, use_by_date: useByDate, from_freezer: fromFreezer }),
        })

        if (!response.ok) {
          const { error } = await response.json()
          if (error === "Recipe already in list") {
            return
          }
          throw new Error("Failed to add recipe to list")
        }

        // Optimistic update
        mutate(
          shoppingLists.map((list) =>
            list.id === listId
              ? {
                  ...list,
                  recipes: [...list.recipes, { recipe, useByDate, mealSlot: defaultSlot(recipe), times: 1, fromFreezer }],
                }
              : list,
          ),
          false,
        )
        // The server sets portions from what's in the freezer
        if (fromFreezer) mutate()
      } catch (err) {
        console.error("[v0] Error adding recipe to list:", err)
        throw new Error("Failed to add recipe to list")
      }
    },
    [recipes, shoppingLists, mutate],
  )

  const removeRecipeFromList = useCallback(
    async (listId: string, recipeId: string) => {
      try {
        // Optimistic update
        mutate(
          shoppingLists.map((list) =>
            list.id === listId
              ? {
                  ...list,
                  recipes: list.recipes.filter((r) => r.recipe.id !== recipeId),
                }
              : list,
          ),
          false,
        )

        const response = await fetch(`/api/shopping-lists/${listId}/recipes/${recipeId}`, {
          method: "DELETE",
        })

        if (!response.ok) {
          throw new Error("Failed to remove recipe from list")
        }

        // Revalidate to ensure consistency
        mutate()
      } catch (err) {
        console.error("[v0] Error removing recipe from list:", err)
        // Revert optimistic update on error
        mutate()
        throw new Error("Failed to remove recipe from list")
      }
    },
    [shoppingLists, mutate],
  )

  const updateRecipeUseByDate = useCallback(
    async (listId: string, recipeId: string, useByDate: string) => {
      try {
        const response = await fetch(`/api/shopping-lists/${listId}/recipes/${recipeId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ use_by_date: useByDate }),
        })

        if (!response.ok) {
          throw new Error("Failed to update use by date")
        }

        // Optimistic update
        mutate(
          shoppingLists.map((list) =>
            list.id === listId
              ? {
                  ...list,
                  recipes: list.recipes.map((r) => (r.recipe.id === recipeId ? { ...r, useByDate } : r)),
                }
              : list,
          ),
          false,
        )
      } catch (err) {
        console.error("[v0] Error updating use by date:", err)
        throw new Error("Failed to update use by date")
      }
    },
    [shoppingLists, mutate],
  )

  const markListAsShopped = useCallback(
    async (listId: string) => {
      try {
        const response = await fetch(`/api/shopping-lists/${listId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ shopped: true }),
        })

        if (!response.ok) {
          throw new Error("Failed to mark list as shopped")
        }

        // Optimistic update
        mutate(
          shoppingLists.map((list) => (list.id === listId ? { ...list, shopped: true } : list)),
          false,
        )
      } catch (err) {
        console.error("[v0] Error marking list as shopped:", err)
        throw new Error("Failed to mark list as shopped")
      }
    },
    [shoppingLists, mutate],
  )

  const deleteShoppingList = useCallback(
    async (listId: string) => {
      try {
        // Optimistic update
        mutate(
          shoppingLists.filter((list) => list.id !== listId),
          false,
        )

        const response = await fetch(`/api/shopping-lists/${listId}`, {
          method: "DELETE",
        })

        if (!response.ok) {
          throw new Error("Failed to delete shopping list")
        }

        // Revalidate to ensure consistency
        mutate()
      } catch (err) {
        console.error("[v0] Error deleting shopping list:", err)
        // Revert optimistic update on error
        mutate()
        throw new Error("Failed to delete shopping list")
      }
    },
    [shoppingLists, mutate],
  )

  const clearAllShoppingLists = useCallback(async () => {
    try {
      // Optimistic update
      mutate([], false)

      const response = await fetch("/api/shopping-lists", {
        method: "DELETE",
      })

      if (!response.ok) {
        throw new Error("Failed to clear shopping lists")
      }

      // Revalidate to ensure consistency
      mutate()
    } catch (err) {
      console.error("[v0] Error clearing shopping lists:", err)
      // Revert optimistic update on error
      mutate()
      throw new Error("Failed to clear shopping lists")
    }
  }, [mutate])

  /** Meal slot, times this week, or cooked. Returns the stock items a cooked recipe used. */
  const updatePlannedRecipe = useCallback(
    async (
      listId: string,
      recipeId: string,
      change: { mealSlot?: MealSlot; times?: number; cooked?: boolean },
    ): Promise<string[]> => {
      mutate(
        shoppingLists.map((list) =>
          list.id === listId
            ? {
                ...list,
                recipes: list.recipes.map((r) =>
                  r.recipe.id === recipeId
                    ? {
                        ...r,
                        ...(change.mealSlot ? { mealSlot: change.mealSlot } : {}),
                        ...(change.times ? { times: change.times } : {}),
                        ...(change.cooked !== undefined
                          ? { cookedAt: change.cooked ? new Date().toISOString() : undefined }
                          : {}),
                      }
                    : r,
                ),
              }
            : list,
        ),
        false,
      )
      const body: Record<string, unknown> = {}
      if (change.mealSlot) body.meal_slot = change.mealSlot
      if (change.times) body.times = change.times
      if (change.cooked !== undefined) body.cooked = change.cooked
      const response = await fetch(`/api/shopping-lists/${listId}/recipes/${recipeId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      if (!response.ok) {
        mutate()
        throw new Error("Failed to update the planned recipe")
      }
      return (await response.json()).usedFromStock ?? []
    },
    [shoppingLists, mutate],
  )

  const updateRecipePortions = useCallback(
    async (listId: string, recipeId: string, portions: number | null) => {
      mutate(
        shoppingLists.map((list) =>
          list.id === listId
            ? {
                ...list,
                recipes: list.recipes.map((r) => (r.recipe.id === recipeId ? { ...r, portions: portions ?? undefined } : r)),
              }
            : list,
        ),
        false,
      )
      const response = await fetch(`/api/shopping-lists/${listId}/recipes/${recipeId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ portions }),
      })
      if (!response.ok) {
        mutate()
        throw new Error("Failed to update portions")
      }
    },
    [shoppingLists, mutate],
  )

  const setInCart = useCallback(
    async (listId: string, inCart: string[]) => {
      mutate(
        shoppingLists.map((list) => (list.id === listId ? { ...list, inCart } : list)),
        false,
      )
      const response = await fetch(`/api/shopping-lists/${listId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ in_cart: inCart }),
      })
      if (!response.ok) {
        mutate()
        throw new Error("Failed to save cart")
      }
    },
    [shoppingLists, mutate],
  )

  return {
    shoppingLists,
    loading: isLoading,
    updateRecipePortions,
    updatePlannedRecipe,
    setInCart,
    createShoppingList,
    renameShoppingList,
    addRecipeToList,
    removeRecipeFromList,
    updateRecipeUseByDate,
    markListAsShopped,
    deleteShoppingList,
    clearAllShoppingLists,
  }
}
