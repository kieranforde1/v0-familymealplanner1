"use client"

import { useState, useMemo, useEffect } from "react"
import dynamic from "next/dynamic"
import { useRecipes } from "@/lib/hooks/use-recipes"
import { usePantry } from "@/lib/hooks/use-pantry"
import { RecipeCard } from "@/components/recipe-card"
import { LoadingSpinner } from "@/components/loading-spinner"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import type { Recipe } from "@/lib/types"
import { getRecipePantryMatch } from "@/lib/utils/ingredient-matcher"
import { MEAL_SLOTS, MEAL_SLOT_LABEL } from "@/lib/meals"

const ImportRecipeDialog = dynamic(
  () => import("@/components/import-recipe-dialog").then((m) => m.ImportRecipeDialog),
  { ssr: false, loading: () => null }
)
const EditRecipeDialog = dynamic(
  () => import("@/components/edit-recipe-dialog").then((m) => m.EditRecipeDialog),
  { ssr: false, loading: () => null }
)
const CookingView = dynamic(
  () => import("@/components/cooking-view").then((m) => m.CookingView),
  { ssr: false, loading: () => null }
)
const RecipeSuggestionsSheet = dynamic(
  () => import("@/components/recipe-suggestions-sheet").then((m) => m.RecipeSuggestionsSheet),
  { ssr: false, loading: () => null }
)
const RecipeHistorySheet = dynamic(
  () => import("@/components/recipe-history-sheet").then((m) => m.RecipeHistorySheet),
  { ssr: false, loading: () => null }
)

export function RecipeLibrary() {
  const { recipes, loading, error, addRecipe, updateRecipe, deleteRecipe, updateRating } = useRecipes()
  const { pantryItems, loading: pantryLoading } = usePantry()
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null)
  const [viewingRecipe, setViewingRecipe] = useState<Recipe | null>(null)
  const [suggestingRecipe, setSuggestingRecipe] = useState<Recipe | null>(null)
  const [historyRecipe, setHistoryRecipe] = useState<Recipe | null>(null)

  const [costs, setCosts] = useState<Record<string, { perPortionPence: number; priced: number; ingredients: number }>>({})

  // Cost per portion from Ocado prices (saved products, else past orders); recipes without any priced ingredient show nothing
  useEffect(() => {
    fetch("/api/ocado/recipe-costs")
      .then((r) => (r.ok ? r.json() : { costs: {} }))
      .then((d) => setCosts(d.costs ?? {}))
      .catch(() => {})
  }, [recipes.length])

  const [searchQuery, setSearchQuery] = useState("")
  const [cookingTimeFilter, setCookingTimeFilter] = useState<string>("all")
  const [proteinFilter, setProteinFilter] = useState<string>("all")
  const [dietaryFilter, setDietaryFilter] = useState<string>("all")
  const [ingredientCountFilter, setIngredientCountFilter] = useState<string>("all")
  const [ratingFilter, setRatingFilter] = useState<string>("all")
  const [mealFilter, setMealFilter] = useState<string>("all")
  const [popularityFilter, setPopularityFilter] = useState<string>("all")
  const [pantryFilter, setPantryFilter] = useState<string>("all")

  // Calculate pantry match for each recipe
  const recipesWithPantryMatch = useMemo(() => {
    const pantryItemNames = pantryItems.map((p) => p.item)
    return recipes.map((recipe) => {
      const ingredientNames = recipe.ingredients.map((i) => i.item)
      const match = getRecipePantryMatch(ingredientNames, pantryItemNames)
      return { recipe, pantryMatch: match }
    })
  }, [recipes, pantryItems])

  const handleCloseEdit = () => {
    setEditingRecipe(null)
  }

  const handleCloseView = () => {
    setViewingRecipe(null)
  }

  const filteredRecipes = recipesWithPantryMatch.filter(({ recipe, pantryMatch }) => {
    // Text search filter
    const matchesSearch =
      recipe.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      recipe.ingredients.some((ing) => ing.item.toLowerCase().includes(searchQuery.toLowerCase()))

    // Cooking time filter
    const matchesCookingTime =
      cookingTimeFilter === "all" ||
      (cookingTimeFilter === "quick" && recipe.cooking_time < 20) ||
      (cookingTimeFilter === "medium" && recipe.cooking_time >= 20 && recipe.cooking_time <= 45) ||
      (cookingTimeFilter === "long" && recipe.cooking_time > 45)

    // Protein filter
    const meatIngredients = recipe.ingredients.filter((ing) => ing.category === "meat")
    const hasProtein = meatIngredients.length > 0
    const proteinType = meatIngredients.length > 0 ? meatIngredients[0].item.toLowerCase() : ""

    const matchesProtein =
      proteinFilter === "all" ||
      (proteinFilter === "chicken" && proteinType.includes("chicken")) ||
      (proteinFilter === "beef" && (proteinType.includes("beef") || proteinType.includes("steak"))) ||
      (proteinFilter === "pork" &&
        (proteinType.includes("pork") || proteinType.includes("bacon") || proteinType.includes("ham"))) ||
      (proteinFilter === "fish" &&
        (proteinType.includes("fish") || proteinType.includes("salmon") || proteinType.includes("tuna"))) ||
      (proteinFilter === "vegetarian" && !hasProtein)

    // Dietary filter
    const hasDairy = recipe.ingredients.some((ing) => ing.category === "dairy")
    const matchesDietary =
      dietaryFilter === "all" ||
      (dietaryFilter === "vegetarian" && !hasProtein) ||
      (dietaryFilter === "dairy-free" && !hasDairy) ||
      (dietaryFilter === "contains-dairy" && hasDairy)

    // Ingredient count filter
    const ingredientCount = recipe.ingredients.length
    const matchesIngredientCount =
      ingredientCountFilter === "all" ||
      (ingredientCountFilter === "few" && ingredientCount <= 5) ||
      (ingredientCountFilter === "moderate" && ingredientCount > 5 && ingredientCount <= 10) ||
      (ingredientCountFilter === "many" && ingredientCount > 10)

    // Rating filter
    const matchesRating =
      ratingFilter === "all" ||
      (ratingFilter === "5" && recipe.rating === 5) ||
      (ratingFilter === "4+" && recipe.rating !== null && recipe.rating >= 4) ||
      (ratingFilter === "3+" && recipe.rating !== null && recipe.rating >= 3) ||
      (ratingFilter === "unrated" && recipe.rating === null)

    // Popularity filter
    const matchesPopularity =
      popularityFilter === "all" ||
      (popularityFilter === "popular" && recipe.times_planned >= 5) ||
      (popularityFilter === "tried" && recipe.times_planned > 0) ||
      (popularityFilter === "untried" && recipe.times_planned === 0)

    // Pantry filter (What Can I Make?)
    const matchesPantry =
      pantryFilter === "all" ||
      (pantryFilter === "ready" && pantryMatch.percentage === 100) ||
      (pantryFilter === "almost" && pantryMatch.percentage >= 75) ||
      (pantryFilter === "partial" && pantryMatch.percentage >= 50) ||
      (pantryFilter === "few" && pantryMatch.percentage < 50)

    const matchesMeal = mealFilter === "all" || (recipe.meal_types?.length ? recipe.meal_types : ["dinner"]).includes(mealFilter)

    return matchesSearch && matchesCookingTime && matchesProtein && matchesDietary && matchesIngredientCount && matchesRating && matchesPopularity && matchesPantry && matchesMeal
  }).map(({ recipe, pantryMatch }) => ({ recipe, pantryMatch }))

  if (loading) return <LoadingSpinner />
  if (error) return <div className="text-center text-red-500">Error: {error}</div>

  return (
    <>
      <RecipeSuggestionsSheet
        recipe={suggestingRecipe}
        open={!!suggestingRecipe}
        onOpenChange={(open) => { if (!open) setSuggestingRecipe(null) }}
        onUpdateRecipe={async (recipeId, data) => { await updateRecipe(recipeId, data); setSuggestingRecipe(null) }}
      />

      <RecipeHistorySheet
        recipe={historyRecipe}
        open={!!historyRecipe}
        onOpenChange={(open) => { if (!open) setHistoryRecipe(null) }}
        onRestore={(restored) => {
          // Update SWR cache and any open cooking view
          updateRecipe(restored.id, {
            name: restored.name,
            cooking_time: restored.cooking_time,
            image: restored.image,
            ingredients: restored.ingredients.map((i) => ({ item: i.item, amount: i.amount, category: i.category })),
            instructions: restored.instructions.map((i: any) => i.instruction ?? i),
          })
          setHistoryRecipe(null)
        }}
      />

      {viewingRecipe ? (
        <CookingView
          key={viewingRecipe.id}
          recipe={viewingRecipe}
          onClose={handleCloseView}
          onEdit={(r) => { setEditingRecipe(r) }}
          onUpdateRecipe={async (recipeId, data) => {
            // Use the server response which has proper Instruction[] objects
            const updated = await updateRecipe(recipeId, data)
            if (updated) setViewingRecipe(updated)
          }}
        />
      ) : (
      <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">Recipe Library</h2>
        <ImportRecipeDialog onAddRecipe={addRecipe} />
      </div>

      <div className="space-y-4 p-4 sm:p-6 border rounded-lg bg-muted/30">
        <div className="relative">
          <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground">🔍</span>
          <Input
            placeholder="Search recipes or ingredients..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-8 gap-3 sm:gap-4">
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Meal</label>
            <select
              value={mealFilter}
              onChange={(e) => setMealFilter(e.target.value)}
              className="w-full p-2 text-sm border rounded-md bg-background"
            >
              <option value="all">All meals</option>
              {MEAL_SLOTS.map((slot) => (
                <option key={slot} value={slot}>
                  {MEAL_SLOT_LABEL[slot]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Cooking Time</label>
            <select
              value={cookingTimeFilter}
              onChange={(e) => setCookingTimeFilter(e.target.value)}
              className="w-full p-2 text-sm border rounded-md bg-background"
            >
              <option value="all">All times</option>
              <option value="quick">Quick (&lt;20 min)</option>
              <option value="medium">Medium (20-45 min)</option>
              <option value="long">Long (&gt;45 min)</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Main Protein</label>
            <select
              value={proteinFilter}
              onChange={(e) => setProteinFilter(e.target.value)}
              className="w-full p-2 text-sm border rounded-md bg-background"
            >
              <option value="all">All proteins</option>
              <option value="chicken">Chicken</option>
              <option value="beef">Beef</option>
              <option value="pork">Pork</option>
              <option value="fish">Fish</option>
              <option value="vegetarian">Vegetarian</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Dietary</label>
            <select
              value={dietaryFilter}
              onChange={(e) => setDietaryFilter(e.target.value)}
              className="w-full p-2 text-sm border rounded-md bg-background"
            >
              <option value="all">All dietary</option>
              <option value="vegetarian">Vegetarian</option>
              <option value="dairy-free">Dairy-free</option>
              <option value="contains-dairy">Contains dairy</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Complexity</label>
            <select
              value={ingredientCountFilter}
              onChange={(e) => setIngredientCountFilter(e.target.value)}
              className="w-full p-2 text-sm border rounded-md bg-background"
            >
              <option value="all">All recipes</option>
              <option value="few">Simple (≤5 ingredients)</option>
              <option value="moderate">Moderate (6-10 ingredients)</option>
              <option value="many">Complex (&gt;10 ingredients)</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Rating</label>
            <select
              value={ratingFilter}
              onChange={(e) => setRatingFilter(e.target.value)}
              className="w-full p-2 text-sm border rounded-md bg-background"
            >
              <option value="all">All ratings</option>
              <option value="5">5 stars only</option>
              <option value="4+">4+ stars</option>
              <option value="3+">3+ stars</option>
              <option value="unrated">Unrated</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Popularity</label>
            <select
              value={popularityFilter}
              onChange={(e) => setPopularityFilter(e.target.value)}
              className="w-full p-2 text-sm border rounded-md bg-background"
            >
              <option value="all">All recipes</option>
              <option value="popular">Popular (5+ times)</option>
              <option value="tried">Tried before</option>
              <option value="untried">Never tried</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">What Can I Make?</label>
            <select
              value={pantryFilter}
              onChange={(e) => setPantryFilter(e.target.value)}
              className="w-full p-2 text-sm border rounded-md bg-background"
            >
              <option value="all">All recipes</option>
              <option value="ready">Ready to cook (100%)</option>
              <option value="almost">Almost ready (75%+)</option>
              <option value="partial">Partial match (50%+)</option>
              <option value="few">Need most items</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <div className="text-xs text-muted-foreground">
            Showing {filteredRecipes.length} of {recipes.length} recipes
          </div>
          {(cookingTimeFilter !== "all" ||
            proteinFilter !== "all" ||
            dietaryFilter !== "all" ||
            ingredientCountFilter !== "all" ||
            ratingFilter !== "all" ||
            popularityFilter !== "all" ||
            pantryFilter !== "all" ||
            mealFilter !== "all" ||
            searchQuery !== "") && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchQuery("")
                setCookingTimeFilter("all")
                setProteinFilter("all")
                setDietaryFilter("all")
                setIngredientCountFilter("all")
                setRatingFilter("all")
                setPopularityFilter("all")
                setPantryFilter("all")
                setMealFilter("all")
              }}
              className="text-xs h-8"
            >
              Clear All Filters
            </Button>
          )}
        </div>
      </div>

      {filteredRecipes.length === 0 ? (
        <div className="text-center py-8">
          {recipes.length === 0 ? (
            <>
              <p className="text-muted-foreground mb-4">No recipes yet. Add your first recipe to get started!</p>
              <p className="text-sm text-muted-foreground mb-6">
                You can manually add recipes or import them from text or JSON format.
              </p>
            </>
          ) : (
            <>
              <p className="text-muted-foreground mb-4">No recipes match your filters.</p>
              <Button
                variant="outline"
                onClick={() => {
                  setSearchQuery("")
                  setCookingTimeFilter("all")
                  setProteinFilter("all")
                  setDietaryFilter("all")
                  setIngredientCountFilter("all")
                  setRatingFilter("all")
                  setPopularityFilter("all")
                  setPantryFilter("all")
                }}
              >
                Clear All Filters
              </Button>
            </>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 lg:gap-8">
          {filteredRecipes.map(({ recipe, pantryMatch }) => (
            <div key={recipe.id} className="relative">
              <RecipeCard
                recipe={recipe}
                onDelete={deleteRecipe}
                onEdit={setEditingRecipe}
                onSelect={setViewingRecipe}
                onHistory={setHistoryRecipe}
                onRatingChange={updateRating}
                showActions={true}
                cost={costs[recipe.id]}
              />
              {pantryItems.length > 0 && (
                <div className="absolute top-2 right-2">
                  <Badge
                    variant={
                      pantryMatch.percentage === 100
                        ? "default"
                        : pantryMatch.percentage >= 75
                          ? "secondary"
                          : "outline"
                    }
                    className={`text-xs ${
                      pantryMatch.percentage === 100
                        ? "bg-green-600 hover:bg-green-700"
                        : pantryMatch.percentage >= 75
                          ? "bg-amber-500 hover:bg-amber-600 text-white"
                          : ""
                    }`}
                    title={
                      pantryMatch.missingIngredients.length > 0
                        ? `Missing: ${pantryMatch.missingIngredients.join(", ")}`
                        : "All ingredients in pantry!"
                    }
                  >
                    {pantryMatch.percentage}% ready
                  </Badge>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {editingRecipe && (
        <EditRecipeDialog
          recipe={editingRecipe}
          onUpdateRecipe={updateRecipe}
          open={true}
          onOpenChange={(open) => { if (!open) handleCloseEdit() }}
        />
      )}
    </div>
      )}
    </>
  )
}
