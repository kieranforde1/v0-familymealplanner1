"use client"

import type { PantryItem } from "@/lib/types"
import useSWR from "swr"
import {
  pantryItemMatchesIngredient,
  normalizeIngredient,
  findDuplicateIngredients,
  ingredientsMatch,
} from "@/lib/utils/ingredient-matcher"

const REVALIDATE_INTERVAL = 60 * 60 * 1000 // 1 hour in milliseconds

async function fetchPantryItems(): Promise<PantryItem[]> {
  const response = await fetch("/api/pantry")
  if (!response.ok) {
    throw new Error("Failed to load pantry items")
  }
  const { data } = await response.json()
  return data || []
}

export function usePantry() {
  const {
    data: pantryItems = [],
    error,
    isLoading,
    mutate,
  } = useSWR<PantryItem[]>("pantry-items", fetchPantryItems, {
    revalidateOnFocus: false,
    revalidateOnReconnect: true,
    refreshInterval: REVALIDATE_INTERVAL,
  })

  const addPantryItem = async (item: string) => {
    try {
      const trimmedItem = item.trim()
      if (!trimmedItem) {
        return
      }

      const normalizedItem = normalizeIngredient(trimmedItem)

      // Check if item already exists using normalized/alias-aware matching
      const exists = pantryItems.some((p) => ingredientsMatch(p.item, trimmedItem))
      if (exists) {
        console.log("[v0] Pantry item already exists:", normalizedItem)
        return
      }

      const response = await fetch("/api/pantry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ item: normalizedItem }),
      })

      if (!response.ok) {
        const { error } = await response.json()
        if (error === "Item already exists") {
          console.log("[v0] Pantry item already exists:", normalizedItem)
          return
        }
        throw new Error("Failed to add pantry item")
      }

      const { data: newItem } = await response.json()

      // Optimistic update with sorted list
      const updatedItems = [...pantryItems, newItem].sort((a, b) => a.item.localeCompare(b.item))
      mutate(updatedItems, false)
    } catch (err) {
      console.error("[v0] Error adding pantry item:", err)
      throw new Error("Failed to add pantry item")
    }
  }

  const removePantryItem = async (itemId: string) => {
    try {
      // Optimistic update
      mutate(
        pantryItems.filter((item) => item.id !== itemId),
        false,
      )

      const response = await fetch(`/api/pantry/${itemId}`, {
        method: "DELETE",
      })

      if (!response.ok) {
        throw new Error("Failed to remove pantry item")
      }

      // Revalidate to ensure consistency
      mutate()
    } catch (err) {
      console.error("[v0] Error removing pantry item:", err)
      // Revert optimistic update on error
      mutate()
      throw new Error("Failed to remove pantry item")
    }
  }

  const togglePantryItemChecked = async (itemId: string) => {
    // Note: The 'checked' field is not in the database schema
    // This is a client-side only feature for UI state
    const updatedItems = pantryItems.map((item) => (item.id === itemId ? { ...item, checked: !item.checked } : item))
    mutate(updatedItems, false)
  }

  const isPantryItem = (item: string): boolean => {
    // Use fuzzy matching to detect similar ingredients
    return pantryItems.some((pantryItem) => pantryItemMatchesIngredient(pantryItem.item, item))
  }

  // Find potential duplicate pantry items
  const getDuplicatePantryItems = (): Map<string, string[]> => {
    const items = pantryItems.map((p) => p.item)
    return findDuplicateIngredients(items)
  }

  // Get normalized version of pantry item name
  const getNormalizedName = (item: string): string => {
    return normalizeIngredient(item)
  }

  return {
    pantryItems,
    loading: isLoading,
    error: error ? "Failed to load pantry items" : null,
    addPantryItem,
    removePantryItem,
    togglePantryItemChecked,
    isPantryItem,
    getDuplicatePantryItems,
    getNormalizedName,
    refetch: () => mutate(),
  }
}
