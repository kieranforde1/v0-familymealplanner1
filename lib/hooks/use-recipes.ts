"use client"

import type { Recipe } from "@/lib/types"
import useSWR from "swr"

const REVALIDATE_INTERVAL = 60 * 60 * 1000 // 1 hour in milliseconds

async function fetchRecipes(): Promise<Recipe[]> {
  const response = await fetch("/api/recipes")
  if (!response.ok) {
    throw new Error("Failed to load recipes")
  }
  const { data } = await response.json()
  return data || []
}

export function useRecipes() {
  const {
    data: recipes = [],
    error,
    isLoading,
    mutate,
  } = useSWR<Recipe[]>("recipes", fetchRecipes, {
    revalidateOnFocus: false,
    revalidateOnReconnect: true,
    refreshInterval: REVALIDATE_INTERVAL,
  })

  const fireCalorieEstimation = async (
    recipeId: string,
    ingredients: { item: string; amount: string; category: string }[],
    servings: number,
  ) => {
    try {
      const res = await fetch("/api/recipes/estimate-calories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ingredients, servings }),
        signal: AbortSignal.timeout(45_000),
      })
      if (!res.ok) return
      const { data } = await res.json()
      if (typeof data?.calories_per_portion !== "number") return
      const patch = await fetch(`/api/recipes/${recipeId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ calories_per_portion: data.calories_per_portion }),
      })
      if (patch.ok) mutate()
    } catch {
      // Fire and forget — calorie estimates are best-effort
    }
  }

  const addRecipe = async (recipeData: {
    name: string
    cooking_time: number
    servings?: number
    image: string
    ingredients: { item: string; amount: string; category: string }[]
    instructions: string[]
  }) => {
    try {
      const response = await fetch("/api/recipes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(recipeData),
      })

      if (!response.ok) {
        throw new Error("Failed to add recipe")
      }

      const { data: newRecipe } = await response.json()

      // Optimistic update
      mutate([newRecipe, ...recipes], false)

      // Background calorie estimation — don't await
      fireCalorieEstimation(newRecipe.id, recipeData.ingredients, recipeData.servings ?? 4)

      return newRecipe
    } catch (err) {
      console.error("[v0] Error adding recipe:", err)
      throw new Error("Failed to add recipe")
    }
  }

  const updateRecipe = async (
    recipeId: string,
    recipeData: {
      name: string
      cooking_time: number
      servings?: number
      meal_types?: string[]
      image: string
      ingredients: { item: string; amount: string; category: string }[]
      instructions: string[]
    },
  ) => {
    try {
      const response = await fetch(`/api/recipes/${recipeId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(recipeData),
      })

      if (!response.ok) {
        throw new Error("Failed to update recipe")
      }

      const { data: updatedRecipe } = await response.json()

      // Optimistic update
      mutate(
        recipes.map((r) => (r.id === recipeId ? updatedRecipe : r)),
        false,
      )

      // Background calorie estimation — don't await
      const currentServings = recipeData.servings ?? recipes.find((r) => r.id === recipeId)?.servings ?? 4
      fireCalorieEstimation(recipeId, recipeData.ingredients, currentServings)

      return updatedRecipe
    } catch (err) {
      console.error("[v0] Error updating recipe:", err)
      throw new Error("Failed to update recipe")
    }
  }

  const deleteRecipe = async (recipeId: string) => {
    try {
      // Optimistic update
      mutate(
        recipes.filter((r) => r.id !== recipeId),
        false,
      )

      const response = await fetch(`/api/recipes/${recipeId}`, {
        method: "DELETE",
      })

      if (!response.ok) {
        throw new Error("Failed to delete recipe")
      }

      // Revalidate to ensure consistency
      mutate()
    } catch (err) {
      console.error("[v0] Error deleting recipe:", err)
      // Revert optimistic update on error
      mutate()
      throw new Error("Failed to delete recipe")
    }
  }

  const updateRating = async (recipeId: string, rating: number | null) => {
    try {
      // Optimistic update
      mutate(
        recipes.map((r) => (r.id === recipeId ? { ...r, rating } : r)),
        false,
      )

      const response = await fetch(`/api/recipes/${recipeId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating }),
      })

      if (!response.ok) {
        throw new Error("Failed to update rating")
      }

      return await response.json()
    } catch (err) {
      console.error("[v0] Error updating rating:", err)
      mutate()
      throw new Error("Failed to update rating")
    }
  }

  const incrementTimesPlanned = async (recipeId: string) => {
    try {
      const recipe = recipes.find((r) => r.id === recipeId)
      const newTimesPlanned = (recipe?.times_planned || 0) + 1

      // Optimistic update
      mutate(
        recipes.map((r) => (r.id === recipeId ? { ...r, times_planned: newTimesPlanned } : r)),
        false,
      )

      const response = await fetch(`/api/recipes/${recipeId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ times_planned: newTimesPlanned }),
      })

      if (!response.ok) {
        throw new Error("Failed to update times planned")
      }

      return await response.json()
    } catch (err) {
      console.error("[v0] Error updating times planned:", err)
      mutate()
      throw new Error("Failed to update times planned")
    }
  }

  return {
    recipes,
    loading: isLoading,
    error: error ? "Failed to load recipes" : null,
    addRecipe,
    updateRecipe,
    deleteRecipe,
    updateRating,
    incrementTimesPlanned,
    refetch: () => mutate(),
  }
}
