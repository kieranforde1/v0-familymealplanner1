"use server"

import { supabaseAdmin } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"

interface ImportData {
  recipes: Array<{
    id: string
    name: string
    cooking_time: number
    image: string
    user_id?: string
    created_at: string
    ingredients: Array<{
      id: string
      recipe_id: string
      item: string
      amount: string
      category: string
    }>
    instructions: Array<{
      id: string
      recipe_id: string
      step_number: number
      instruction: string
    }>
  }>
  pantryItems: Array<{
    id: string
    item: string
    user_id?: string
    created_at: string
    checked?: boolean
  }>
  shoppingLists: Array<{
    id: string
    name?: string
    shopped?: boolean
    recipes: Array<{
      id: string
      name: string
      cooking_time: number
      image: string
      user_id?: string
      created_at: string
      use_by_date?: string
      ingredients: Array<{
        id: string
        recipe_id: string
        item: string
        amount: string
        category: string
      }>
      instructions: Array<{
        id: string
        recipe_id: string
        step_number: number
        instruction: string
      }>
    }>
  }>
}

export async function importAppData(jsonData: string) {
  try {
    console.log("[v0] Starting import process...")
    const data: ImportData = JSON.parse(jsonData)

    let recipesImported = 0
    let pantryImported = 0
    let shoppingListsImported = 0

    // Import recipes with ingredients and instructions
    if (data.recipes && Array.isArray(data.recipes)) {
      for (const recipe of data.recipes) {
        // Check if recipe already exists
        const { data: existingRecipe } = await supabaseAdmin
          .from("recipes")
          .select("id")
          .eq("name", recipe.name)
          .single()

        if (existingRecipe) {
          console.log(`[v0] Recipe "${recipe.name}" already exists, skipping`)
          continue
        }

        // Insert recipe
        const { data: insertedRecipe, error: recipeError } = await supabaseAdmin
          .from("recipes")
          .insert({
            name: recipe.name,
            cooking_time: recipe.cooking_time,
            image: recipe.image,
          })
          .select()
          .single()

        if (recipeError || !insertedRecipe) {
          console.error(`[v0] Error inserting recipe "${recipe.name}":`, recipeError)
          continue
        }

        // Insert ingredients
        if (recipe.ingredients && Array.isArray(recipe.ingredients)) {
          const ingredients = recipe.ingredients.map((ing) => ({
            recipe_id: insertedRecipe.id,
            item: ing.item,
            amount: ing.amount,
            category: ing.category,
          }))

          const { error: ingredientsError } = await supabaseAdmin.from("ingredients").insert(ingredients)

          if (ingredientsError) {
            console.error(`[v0] Error inserting ingredients for "${recipe.name}":`, ingredientsError)
          }
        }

        // Insert instructions
        if (recipe.instructions && Array.isArray(recipe.instructions)) {
          const instructions = recipe.instructions.map((inst) => ({
            recipe_id: insertedRecipe.id,
            step_number: inst.step_number,
            instruction: inst.instruction,
          }))

          const { error: instructionsError } = await supabaseAdmin.from("instructions").insert(instructions)

          if (instructionsError) {
            console.error(`[v0] Error inserting instructions for "${recipe.name}":`, instructionsError)
          }
        }

        recipesImported++
      }
    }

    // Import pantry items
    if (data.pantryItems && Array.isArray(data.pantryItems)) {
      for (const item of data.pantryItems) {
        // Check if item already exists
        const { data: existingItem } = await supabaseAdmin
          .from("pantry_items")
          .select("id")
          .eq("item", item.item)
          .single()

        if (existingItem) {
          console.log(`[v0] Pantry item "${item.item}" already exists, skipping`)
          continue
        }

        const { error: pantryError } = await supabaseAdmin.from("pantry_items").insert({
          item: item.item,
        })

        if (pantryError) {
          console.error(`[v0] Error inserting pantry item "${item.item}":`, pantryError)
          continue
        }

        pantryImported++
      }
    }

    // Import shopping lists
    if (data.shoppingLists && Array.isArray(data.shoppingLists)) {
      for (const list of data.shoppingLists) {
        // Insert shopping list
        const { data: insertedList, error: listError } = await supabaseAdmin
          .from("shopping_lists")
          .insert({
            name: list.name || "Imported List",
            shopped: list.shopped || false,
          })
          .select()
          .single()

        if (listError || !insertedList) {
          console.error(`[v0] Error inserting shopping list:`, listError)
          continue
        }

        // Import recipes in the shopping list
        if (list.recipes && Array.isArray(list.recipes)) {
          for (const recipe of list.recipes) {
            // Find or create the recipe
            let recipeId: string | null = null

            // Check if recipe already exists
            const { data: existingRecipe } = await supabaseAdmin
              .from("recipes")
              .select("id")
              .eq("name", recipe.name)
              .single()

            if (existingRecipe) {
              recipeId = existingRecipe.id
            } else {
              // Insert recipe
              const { data: insertedRecipe, error: recipeError } = await supabaseAdmin
                .from("recipes")
                .insert({
                  name: recipe.name,
                  cooking_time: recipe.cooking_time,
                  image: recipe.image,
                })
                .select()
                .single()

              if (recipeError || !insertedRecipe) {
                console.error(`[v0] Error inserting recipe "${recipe.name}":`, recipeError)
                continue
              }

              recipeId = insertedRecipe.id

              // Insert ingredients
              if (recipe.ingredients && Array.isArray(recipe.ingredients)) {
                const ingredients = recipe.ingredients.map((ing) => ({
                  recipe_id: insertedRecipe.id,
                  item: ing.item,
                  amount: ing.amount,
                  category: ing.category,
                }))

                await supabaseAdmin.from("ingredients").insert(ingredients)
              }

              // Insert instructions
              if (recipe.instructions && Array.isArray(recipe.instructions)) {
                const instructions = recipe.instructions.map((inst) => ({
                  recipe_id: insertedRecipe.id,
                  step_number: inst.step_number,
                  instruction: inst.instruction,
                }))

                await supabaseAdmin.from("instructions").insert(instructions)
              }
            }

            // Link recipe to shopping list
            if (recipeId) {
              const { error: linkError } = await supabaseAdmin.from("shopping_list_recipes").insert({
                shopping_list_id: insertedList.id,
                recipe_id: recipeId,
                use_by_date: recipe.use_by_date || null,
              })

              if (linkError) {
                console.error(`[v0] Error linking recipe to shopping list:`, linkError)
              }
            }
          }
        }

        shoppingListsImported++
      }
    }

    revalidatePath("/")

    console.log("[v0] Import completed successfully:", {
      recipes: recipesImported,
      pantryItems: pantryImported,
      shoppingLists: shoppingListsImported,
    })

    return {
      success: true,
      stats: {
        recipes: recipesImported,
        pantryItems: pantryImported,
        shoppingLists: shoppingListsImported,
      },
    }
  } catch (error) {
    console.error("[v0] Import error:", error)
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error occurred",
    }
  }
}
