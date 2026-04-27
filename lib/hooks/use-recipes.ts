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

  const addRecipe = async (recipeData: {
    name: string
    cooking_time: number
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

  return {
    recipes,
    loading: isLoading,
    error: error ? "Failed to load recipes" : null,
    addRecipe,
    updateRecipe,
    deleteRecipe,
    refetch: () => mutate(),
  }
}
