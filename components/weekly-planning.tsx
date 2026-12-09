"use client"
import { useState, useEffect, useMemo } from "react"
import { useRecipes } from "@/lib/hooks/use-recipes"
import { useShoppingLists } from "@/lib/hooks/use-shopping-lists"
import { usePantry } from "@/lib/hooks/use-pantry"
import { getRecipePantryMatch } from "@/lib/utils/ingredient-matcher"
import { LoadingSpinner } from "@/components/loading-spinner"
import { CookingView } from "@/components/cooking-view"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { ChefHat } from "@/components/ui/icons"
import { cn } from "@/lib/utils"
import type { Recipe } from "@/lib/types"
import { toast } from "@/hooks/use-toast"
import { MEAL_SLOTS, MEAL_SLOT_LABEL, type MealSlot } from "@/lib/meals"
import { ingredientKey } from "@/lib/shopping/aggregate"
import type { StockItem } from "@/lib/orders/stock"
import { defrostFor, freezerSuggestions, inFreezer } from "@/lib/orders/freezer"

const SLOT_ORDER: Record<string, number> = Object.fromEntries(MEAL_SLOTS.map((s, i) => [s, i]))

function daysUntil(date: string): number {
  const now = new Date()
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((Date.parse(`${date}T00:00:00Z`) - today) / 86400000)
}

// "Mon night" for the evening before a planned date; "the night before" without one
function nightBefore(planned?: string): string {
  if (!planned) return "the night before"
  const d = new Date(planned)
  if (Number.isNaN(d.getTime())) return "the night before"
  d.setDate(d.getDate() - 1)
  return `${d.toLocaleDateString("en-GB", { weekday: "short" })} night`
}

function shortDay(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short" })
}

interface RecipeLibrarySidebarProps {
  searchQuery: string
  setSearchQuery: (q: string) => void
  cookingTimeFilter: string
  setCookingTimeFilter: (v: string) => void
  proteinFilter: string
  setProteinFilter: (v: string) => void
  ratingFilter: string
  setRatingFilter: (v: string) => void
  popularityFilter: string
  setPopularityFilter: (v: string) => void
  pantryFilter: string
  setPantryFilter: (v: string) => void
  filteredRecipes: Recipe[]
  totalRecipes: number
  isRecipeSelected: (id: string) => boolean
  handleAddRecipe: (recipe: Recipe) => void
}

function RecipeLibrarySidebar({
  searchQuery,
  setSearchQuery,
  cookingTimeFilter,
  setCookingTimeFilter,
  proteinFilter,
  setProteinFilter,
  ratingFilter,
  setRatingFilter,
  popularityFilter,
  setPopularityFilter,
  pantryFilter,
  setPantryFilter,
  filteredRecipes,
  totalRecipes,
  isRecipeSelected,
  handleAddRecipe,
}: RecipeLibrarySidebarProps) {
  const [filtersOpen, setFiltersOpen] = useState(false)
  const activeFilterCount = [cookingTimeFilter, proteinFilter, ratingFilter, popularityFilter, pantryFilter].filter(v => v !== "all").length

  return (
    <div className="flex flex-col h-full">
      <div className="p-2 border-b flex-shrink-0">
        <div className="relative mb-2">
          <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground">🔍</span>
          <Input
            placeholder="Search recipes..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>

        <button
          onClick={() => setFiltersOpen(o => !o)}
          className="w-full flex items-center justify-between px-2 py-1.5 text-xs rounded-md hover:bg-muted transition-colors text-muted-foreground"
        >
          <span className="font-medium">
            Filters{activeFilterCount > 0 ? ` (${activeFilterCount} active)` : ""}
          </span>
          <span>{filtersOpen ? "▲" : "▼"}</span>
        </button>

        {filtersOpen && (
          <div className="space-y-1.5 mt-1.5">
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-0.5 block">Time</label>
                <select
                  value={cookingTimeFilter}
                  onChange={(e) => setCookingTimeFilter(e.target.value)}
                  className="w-full py-1 px-1.5 text-xs border rounded-md bg-background"
                >
                  <option value="all">All</option>
                  <option value="quick">&lt;20 min</option>
                  <option value="medium">20-45 min</option>
                  <option value="long">&gt;45 min</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground mb-0.5 block">Protein</label>
                <select
                  value={proteinFilter}
                  onChange={(e) => setProteinFilter(e.target.value)}
                  className="w-full py-1 px-1.5 text-xs border rounded-md bg-background"
                >
                  <option value="all">All</option>
                  <option value="chicken">Chicken</option>
                  <option value="beef">Beef</option>
                  <option value="pork">Pork</option>
                  <option value="fish">Fish</option>
                  <option value="vegetarian">Veggie</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground mb-0.5 block">Rating</label>
                <select
                  value={ratingFilter}
                  onChange={(e) => setRatingFilter(e.target.value)}
                  className="w-full py-1 px-1.5 text-xs border rounded-md bg-background"
                >
                  <option value="all">All</option>
                  <option value="5">5 ★ only</option>
                  <option value="4+">4+ ★</option>
                  <option value="3+">3+ ★</option>
                  <option value="unrated">Unrated</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground mb-0.5 block">Popularity</label>
                <select
                  value={popularityFilter}
                  onChange={(e) => setPopularityFilter(e.target.value)}
                  className="w-full py-1 px-1.5 text-xs border rounded-md bg-background"
                >
                  <option value="all">All</option>
                  <option value="popular">Popular</option>
                  <option value="tried">Tried</option>
                  <option value="untried">Untried</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground mb-0.5 block">What Can I Make?</label>
              <select
                value={pantryFilter}
                onChange={(e) => setPantryFilter(e.target.value)}
                className="w-full py-1 px-1.5 text-xs border rounded-md bg-background"
              >
                <option value="all">All recipes</option>
                <option value="ready">Ready to cook (100%)</option>
                <option value="almost">Almost ready (75%+)</option>
                <option value="partial">Partial match (50%+)</option>
                <option value="few">Need most items</option>
              </select>
            </div>

            {activeFilterCount > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setCookingTimeFilter("all")
                  setProteinFilter("all")
                  setRatingFilter("all")
                  setPopularityFilter("all")
                  setPantryFilter("all")
                }}
                className="w-full text-xs h-7"
              >
                Clear Filters
              </Button>
            )}
          </div>
        )}
      </div>
      <div className="p-2 space-y-2 overflow-y-auto flex-1">
        <div className="text-xs text-muted-foreground mb-2">
          {filteredRecipes.length} of {totalRecipes} recipes
        </div>
        {filteredRecipes.map((recipe) => (
          <div
            key={recipe.id}
            className={cn(
              "p-3 rounded-lg border cursor-pointer transition-colors",
              isRecipeSelected(recipe.id) ? "bg-primary/10 border-primary" : "hover:bg-muted",
            )}
            onClick={() => handleAddRecipe(recipe)}
          >
            <div className="flex items-start gap-2">
              <div className="flex-1 min-w-0">
                <h4 className="font-serif font-medium leading-snug break-words text-base sm:text-lg">{recipe.name}</h4>
                <div className="flex items-center gap-2 mt-1 flex-wrap">
                  <Badge variant="outline" className="text-xs">
                    {recipe.cooking_time}m
                  </Badge>
                  {recipe.calories_per_portion != null && (
                    <span className="text-xs text-muted-foreground">~{recipe.calories_per_portion} kcal</span>
                  )}
                </div>
              </div>
              {isRecipeSelected(recipe.id) && (
                <div className="text-primary flex-shrink-0">
                  <span className="text-xl">✓</span>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

const formatDate = (date: Date) => {
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  })
}

export function WeeklyPlanning() {
  const { recipes, loading: recipesLoading, incrementTimesPlanned, updateRecipe } = useRecipes()
  const { pantryItems } = usePantry()
  const {
    shoppingLists,
    loading: shoppingListsLoading,
    createShoppingList,
    renameShoppingList,
    addRecipeToList,
    removeRecipeFromList,
    updateRecipeUseByDate,
    updateRecipePortions,
    updatePlannedRecipe,
    deleteShoppingList,
    clearAllShoppingLists,
  } = useShoppingLists()

  const [cookingRecipe, setCookingRecipe] = useState<Recipe | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null)
  const [newGroupName, setNewGroupName] = useState("")
  const [isCreatingGroup, setIsCreatingGroup] = useState(false)
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null)
  const [editingGroupName, setEditingGroupName] = useState("")

  const [cookingTimeFilter, setCookingTimeFilter] = useState<string>("all")
  const [proteinFilter, setProteinFilter] = useState<string>("all")
  const [ratingFilter, setRatingFilter] = useState<string>("all")
  const [popularityFilter, setPopularityFilter] = useState<string>("all")
  const [pantryFilter, setPantryFilter] = useState<string>("all")

  const [openDatePickerId, setOpenDatePickerId] = useState<string | null>(null)

  const [isMobile, setIsMobile] = useState(false)
  const [stock, setStock] = useState<StockItem[]>([])

  // Food in the house from Ocado orders, for use-by hints
  useEffect(() => {
    fetch("/api/ocado/stock")
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((d) => setStock(d.data ?? []))
      .catch(() => {})
  }, [])

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768)
    checkMobile()
    window.addEventListener("resize", checkMobile)
    return () => window.removeEventListener("resize", checkMobile)
  }, [])

  const loading = recipesLoading || shoppingListsLoading

  const activeShoppingLists = shoppingLists.filter((list) => !list.shopped)
  const selectedGroup = selectedGroupId
    ? shoppingLists.find((list) => list.id === selectedGroupId)
    : activeShoppingLists[0] || null

  useEffect(() => {
    if (!selectedGroupId && activeShoppingLists.length > 0) {
      setSelectedGroupId(activeShoppingLists[0].id)
    }
  }, [selectedGroupId, activeShoppingLists])

  const handleAddRecipe = async (recipe: Recipe, fromFreezer = false) => {
    try {
      if (!selectedGroup) {
        const newList = await createShoppingList("Group A")

        if (!newList?.id) {
          console.error("[v0] Failed to create new shopping list")
          return
        }

        setSelectedGroupId(newList.id)
        await addRecipeToList(newList.id, recipe.id, undefined, fromFreezer)
      } else {
        await addRecipeToList(selectedGroup.id, recipe.id, undefined, fromFreezer)
      }

      // Increment the times_planned counter for tracking popularity
      try {
        await incrementTimesPlanned(recipe.id)
      } catch (err) {
        // Don't fail the whole operation if this fails
        console.error("[v0] Failed to increment times planned:", err)
      }

      if (isMobile) {
        setSidebarOpen(false)
      }
    } catch (error) {
      console.error("[v0] Failed to add recipe to shopping list:", error)
    }
  }

  const handleRenameGroup = async (groupId: string) => {
    if (!editingGroupName.trim()) return

    try {
      await renameShoppingList(groupId, editingGroupName.trim())
      setEditingGroupId(null)
      setEditingGroupName("")
    } catch (error) {
      console.error("Failed to rename group:", error)
    }
  }

  const handleRemoveRecipe = async (recipeId: string) => {
    if (!selectedGroup) return

    try {
      await removeRecipeFromList(selectedGroup.id, recipeId)
    } catch (error) {
      console.error("Failed to remove recipe from shopping list:", error)
    }
  }

  const handlePortionsChange = async (recipe: Recipe, current: number, change: number) => {
    if (!selectedGroup) return
    const next = Math.max(1, Math.min(100, current + change))
    if (next === current) return
    try {
      // Back to the recipe's own servings is stored as "not set"
      await updateRecipePortions(selectedGroup.id, recipe.id, next === (recipe.servings ?? 4) ? null : next)
    } catch {
      toast({ title: "Couldn't change portions", variant: "destructive" })
    }
  }

  const handleDateChange = async (recipeId: string, date: Date | undefined) => {
    if (!selectedGroup || !date) return

    try {
      await updateRecipeUseByDate(selectedGroup.id, recipeId, date.toISOString())
      setOpenDatePickerId(null)
    } catch (error) {
      console.error("Failed to update use by date:", error)
    }
  }

  const handleDeleteGroup = async (groupId: string) => {
    try {
      await deleteShoppingList(groupId)
      if (selectedGroupId === groupId) {
        const remainingGroups = activeShoppingLists.filter((list) => list.id !== groupId)
        setSelectedGroupId(remainingGroups.length > 0 ? remainingGroups[0].id : null)
      }
    } catch (error) {
      console.error("Failed to delete group:", error)
    }
  }

  const handleCreateGroup = async () => {
    if (!newGroupName.trim()) return

    try {
      setIsCreatingGroup(true)
      const newList = await createShoppingList(newGroupName.trim())
      if (newList?.id) {
        setSelectedGroupId(newList.id)
      }
      setIsCreatingGroup(false)
      setNewGroupName("")
    } catch (error) {
      console.error("Failed to create new group:", error)
      setIsCreatingGroup(false)
    }
  }

  const openCookingView = (recipe: Recipe) => {
    setCookingRecipe(recipe)
  }

  const recipesWithPantryMatch = useMemo(() => {
    const pantryItemNames = pantryItems.map((p) => p.item)
    return recipes.map((recipe) => {
      const ingredientNames = recipe.ingredients.map((i) => i.item)
      const match = getRecipePantryMatch(ingredientNames, pantryItemNames)
      return { recipe, pantryMatch: match }
    })
  }, [recipes, pantryItems])

  const filteredRecipes = recipesWithPantryMatch
    .filter(({ recipe, pantryMatch }) => {
      const matchesSearch =
        recipe.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        recipe.ingredients.some((ing) => ing.item.toLowerCase().includes(searchQuery.toLowerCase()))

      const matchesCookingTime =
        cookingTimeFilter === "all" ||
        (cookingTimeFilter === "quick" && recipe.cooking_time < 20) ||
        (cookingTimeFilter === "medium" && recipe.cooking_time >= 20 && recipe.cooking_time <= 45) ||
        (cookingTimeFilter === "long" && recipe.cooking_time > 45)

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

      const matchesRating =
        ratingFilter === "all" ||
        (ratingFilter === "5" && recipe.rating === 5) ||
        (ratingFilter === "4+" && recipe.rating !== null && recipe.rating >= 4) ||
        (ratingFilter === "3+" && recipe.rating !== null && recipe.rating >= 3) ||
        (ratingFilter === "unrated" && recipe.rating === null)

      const matchesPopularity =
        popularityFilter === "all" ||
        (popularityFilter === "popular" && recipe.times_planned >= 5) ||
        (popularityFilter === "tried" && recipe.times_planned > 0) ||
        (popularityFilter === "untried" && recipe.times_planned === 0)

      const matchesPantry =
        pantryFilter === "all" ||
        (pantryFilter === "ready" && pantryMatch.percentage === 100) ||
        (pantryFilter === "almost" && pantryMatch.percentage >= 75) ||
        (pantryFilter === "partial" && pantryMatch.percentage >= 50) ||
        (pantryFilter === "few" && pantryMatch.percentage < 50)

      return matchesSearch && matchesCookingTime && matchesProtein && matchesRating && matchesPopularity && matchesPantry
    })
    .map(({ recipe }) => recipe)

  const selectedRecipeIds = selectedGroup?.recipes.filter((r) => r.recipe && r.recipe.id).map((r) => r.recipe.id) || []

  const selectedRecipes = selectedGroup?.recipes.filter((r) => r.recipe && r.recipe.id) || []

  // Earliest use-by of stock each recipe would use (frozen food left out)
  const stockUseBy = useMemo(() => {
    const byKey = new Map<string, StockItem>()
    for (const s of stock) {
      if (!s.ingredient_key || !s.use_by || inFreezer(s)) continue
      const key = ingredientKey(s.ingredient_key)
      const prev = byKey.get(key)
      if (!prev || s.use_by < prev.use_by!) byKey.set(key, s)
    }
    return (recipe: Recipe) => {
      const found = recipe.ingredients
        .map((i) => byKey.get(ingredientKey(i.item)))
        .filter((s): s is StockItem => !!s)
        .sort((a, b) => a.use_by!.localeCompare(b.use_by!))
      return found
    }
  }, [stock])

  // Recipes that use up leftovers in the pantry (items with a known amount) or stock that needs using soon
  const useItUp = useMemo(() => {
    const leftovers = Array.from(
      new Set([
        ...pantryItems.filter((p) => p.qty != null && p.qty > 0).map((p) => p.item),
        ...stock
          // Due in the next 3 days; anything already past its use-by is most likely gone
          .filter((s) => s.ingredient_key && s.use_by && !inFreezer(s) && daysUntil(s.use_by) <= 3 && daysUntil(s.use_by) >= 0)
          .map((s) => s.ingredient_key!),
      ]),
    )
    if (leftovers.length === 0) return []
    return recipes
      .filter((r) => !selectedRecipeIds.includes(r.id))
      .map((recipe) => {
        const uses = leftovers.filter((item) =>
          getRecipePantryMatch(recipe.ingredients.map((i) => i.item), [item]).matched > 0,
        )
        return { recipe, uses }
      })
      .filter((r) => r.uses.length > 0)
      .sort((a, b) => b.uses.length - a.uses.length || (b.recipe.rating ?? 0) - (a.recipe.rating ?? 0))
      .slice(0, 3)
  }, [recipes, pantryItems, stock, selectedRecipeIds.join(",")])

  // Recipes that use frozen ingredients, longest in the freezer first
  const fromFreezer = useMemo(
    () => freezerSuggestions(stock, recipes, new Set(selectedRecipeIds)),
    [stock, recipes, selectedRecipeIds.join(",")],
  )

  // Home-cooked meals in the freezer, by recipe, with portions left
  const freezerMeals = useMemo(() => {
    const byRecipe = new Map<string, { recipe: Recipe; portions: number; since: string }>()
    for (const s of stock) {
      if (!s.recipe_id || s.quantity <= 0) continue
      const recipe = recipes.find((r) => r.id === s.recipe_id)
      if (!recipe) continue
      const prev = byRecipe.get(recipe.id)
      const since = s.frozen_on ?? s.arrived_on
      byRecipe.set(recipe.id, {
        recipe,
        portions: (prev?.portions ?? 0) + s.quantity,
        since: prev && prev.since < since ? prev.since : since,
      })
    }
    return Array.from(byRecipe.values()).sort((a, b) => a.since.localeCompare(b.since))
  }, [stock, recipes])

  const [freezing, setFreezing] = useState<{ recipeId: string; portions: number } | null>(null)

  const freezeLeftovers = async (recipe: Recipe, portions: number) => {
    const res = await fetch("/api/ocado/stock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipe_id: recipe.id, quantity: portions }),
    })
    if (!res.ok) {
      toast({ title: "Couldn't add to the freezer", variant: "destructive" })
      return
    }
    const { data } = await res.json()
    setStock((prev) => [...prev, data])
    setFreezing(null)
    toast({ title: `${portions} portion${portions === 1 ? "" : "s"} of ${recipe.name} in the freezer` })
  }

  // Meals in slot order; within a slot, uncooked first and the one using the most urgent food first
  const orderedRecipes = useMemo(
    () =>
      [...selectedRecipes].sort((a, b) => {
        const slot = (SLOT_ORDER[a.mealSlot] ?? 2) - (SLOT_ORDER[b.mealSlot] ?? 2)
        if (slot) return slot
        if (!!a.cookedAt !== !!b.cookedAt) return a.cookedAt ? 1 : -1
        const ua = stockUseBy(a.recipe)[0]?.use_by ?? "9999"
        const ub = stockUseBy(b.recipe)[0]?.use_by ?? "9999"
        return ua.localeCompare(ub)
      }),
    [selectedRecipes, stockUseBy],
  )

  const handlePlannedChange = async (recipe: Recipe, change: { mealSlot?: MealSlot; times?: number; cooked?: boolean }) => {
    if (!selectedGroup) return
    try {
      const used = await updatePlannedRecipe(selectedGroup.id, recipe.id, change)
      if (change.cooked) {
        toast({
          title: `${selectedRecipes.find((r) => r.recipe.id === recipe.id)?.fromFreezer ? "Ate" : "Cooked"} ${recipe.name}`,
          description: used.length ? `Taken out of stock: ${used.join(", ")}` : undefined,
        })
        // Reload what's left, including freezer portions
        fetch("/api/ocado/stock")
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => d && setStock(d.data ?? []))
          .catch(() => {})
      }
    } catch {
      toast({ title: "Couldn't save that", variant: "destructive" })
    }
  }

  const totalCookingTime = selectedRecipes.reduce((total, recipeWithUseBy) => {
    if (!recipeWithUseBy.recipe || typeof recipeWithUseBy.recipe.cooking_time !== "number") {
      return total
    }
    return total + recipeWithUseBy.recipe.cooking_time
  }, 0)

  const isRecipeSelected = (recipeId: string) => selectedRecipeIds.includes(recipeId)

  const sidebarProps = {
    searchQuery,
    setSearchQuery,
    cookingTimeFilter,
    setCookingTimeFilter,
    proteinFilter,
    setProteinFilter,
    ratingFilter,
    setRatingFilter,
    popularityFilter,
    setPopularityFilter,
    pantryFilter,
    setPantryFilter,
    filteredRecipes,
    totalRecipes: recipes.length,
    isRecipeSelected,
    handleAddRecipe,
  }

  if (cookingRecipe) {
    return (
      <CookingView
        key={cookingRecipe.id}
        recipe={cookingRecipe}
        onClose={() => setCookingRecipe(null)}
        onUpdateRecipe={async (recipeId, data) => {
          const updated = await updateRecipe(recipeId, data)
          if (updated) setCookingRecipe(updated)
        }}
      />
    )
  }

  if (loading) return <LoadingSpinner />

  return (
    <div className="flex">
      {isMobile && (
        <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
          <SheetContent side="left" className="w-full max-w-full p-0 flex flex-col">
            <SheetHeader className="p-4 border-b flex-shrink-0">
              <SheetTitle>Recipe Library</SheetTitle>
            </SheetHeader>
            <div className="flex-1 overflow-hidden">
              <RecipeLibrarySidebar {...sidebarProps} />
            </div>
          </SheetContent>
        </Sheet>
      )}

      {!isMobile && sidebarOpen && (
        <div className="w-80 border-r bg-background flex-shrink-0 h-[calc(100vh-120px)] flex flex-col">
          <div className="p-3 border-b flex items-center justify-between flex-shrink-0">
            <h3 className="font-semibold">Recipe Library</h3>
            <Button variant="ghost" size="sm" onClick={() => setSidebarOpen(false)}>
              <span className="text-lg">×</span>
            </Button>
          </div>
          <div className="flex-1 min-h-0 overflow-auto">
            <RecipeLibrarySidebar {...sidebarProps} />
          </div>
        </div>
      )}

      <div className="flex-1 min-w-0">
        <div className="p-4 space-y-6">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-4 flex-wrap">
              <h2 className="text-2xl sm:text-3xl font-serif font-bold tracking-tight">Meal Planning</h2>
              {!sidebarOpen && (
                <Button variant="outline" size="sm" onClick={() => setSidebarOpen(true)}>
                  <span className="mr-2">📋</span>
                  <span className="hidden sm:inline">Recipe Library</span>
                  <span className="sm:hidden">Recipes</span>
                </Button>
              )}
            </div>
            {activeShoppingLists.length > 0 && (
              <Button variant="outline" size="sm" onClick={clearAllShoppingLists}>
                <span className="hidden sm:inline">Clear All Groups</span>
                <span className="sm:hidden">Clear All</span>
              </Button>
            )}
          </div>

          <Tabs value={selectedGroupId || "create"} onValueChange={setSelectedGroupId} className="w-full">
            <div className="mb-4 overflow-x-auto">
              <TabsList className="h-10 p-1 bg-muted rounded-lg inline-flex">
                {activeShoppingLists.map((group) => (
                  <TabsTrigger
                    key={group.id}
                    value={group.id}
                    className="relative px-3 py-2 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm rounded-md whitespace-nowrap"
                  >
                    {group.name}
                    <Badge variant="secondary" className="ml-2 text-xs h-5 px-1.5">
                      {group.recipes.length}
                    </Badge>
                  </TabsTrigger>
                ))}
                <TabsTrigger
                  value="create"
                  className="px-3 py-2 text-sm font-medium text-muted-foreground transition-all data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm rounded-md whitespace-nowrap"
                >
                  + New
                </TabsTrigger>
              </TabsList>
            </div>

            <TabsContent value="create" className="mt-0">
              <Card>
                <CardHeader>
                  <CardTitle>Create New Recipe Group</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex gap-2">
                    <Input
                      placeholder="Group name..."
                      value={newGroupName}
                      onChange={(e) => setNewGroupName(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleCreateGroup()}
                      className="flex-1"
                    />
                    <Button onClick={handleCreateGroup} disabled={!newGroupName.trim() || isCreatingGroup}>
                      <span className="mr-1">+</span>
                      <span className="hidden sm:inline">Create Group</span>
                      <span className="sm:hidden">Create</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {activeShoppingLists.map((group) => (
              <TabsContent key={group.id} value={group.id} className="mt-0">
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        {editingGroupId === group.id ? (
                          <div className="flex items-center gap-2">
                            <Input
                              value={editingGroupName}
                              onChange={(e) => setEditingGroupName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") handleRenameGroup(group.id)
                                if (e.key === "Escape") {
                                  setEditingGroupId(null)
                                  setEditingGroupName("")
                                }
                              }}
                              className="h-8 w-32 sm:w-48 text-lg font-bold"
                              autoFocus
                            />
                            <Button size="sm" onClick={() => handleRenameGroup(group.id)} className="h-8 w-8 p-0">
                              ✓
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setEditingGroupId(null)
                                setEditingGroupName("")
                              }}
                              className="h-8 w-8 p-0"
                            >
                              ×
                            </Button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <CardTitle className="cursor-pointer hover:text-primary transition-colors text-base sm:text-xl">
                              {group.name}
                            </CardTitle>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setEditingGroupId(group.id)
                                setEditingGroupName(group.name)
                              }}
                              className="h-8 w-8 p-0 opacity-60 hover:opacity-100"
                            >
                              ✏️
                            </Button>
                          </div>
                        )}
                        {selectedRecipes.length > 0 && (
                          <Badge variant="secondary" className="text-xs">
                            {selectedRecipes.length} recipes • {totalCookingTime}m
                          </Badge>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteGroup(group.id)}
                        className="text-destructive hover:text-destructive text-xs"
                      >
                        Delete
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {useItUp.length > 0 && (
                      <div className="mb-4 rounded-lg border border-dashed p-3">
                        <p className="text-xs font-medium text-muted-foreground mb-2">Use up what&apos;s left over</p>
                        <div className="flex flex-col gap-1.5">
                          {useItUp.map(({ recipe, uses }) => (
                            <div key={recipe.id} className="flex items-center justify-between gap-2 text-sm">
                              <span className="min-w-0 truncate">
                                {recipe.image} {recipe.name}
                                <span className="text-xs text-muted-foreground"> · uses {uses.join(", ")}</span>
                              </span>
                              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => handleAddRecipe(recipe)}>
                                + Add
                              </Button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {(freezerMeals.length > 0 || fromFreezer.length > 0) && (
                      <div className="mb-4 rounded-lg border border-dashed border-sky-300 p-3">
                        <p className="text-xs font-medium text-muted-foreground mb-2">❄️ From the freezer</p>
                        <div className="flex flex-col gap-1.5">
                          {freezerMeals.map(({ recipe, portions, since }) => {
                            const planned = selectedRecipeIds.includes(recipe.id)
                            return (
                              <div key={`meal-${recipe.id}`} className="flex items-center justify-between gap-2 text-sm">
                                <span className="min-w-0 truncate">
                                  {recipe.image} {recipe.name}
                                  <span className="text-xs text-muted-foreground">
                                    {" "}
                                    · {Number(portions.toFixed(1))} portion{portions === 1 ? "" : "s"} frozen{" "}
                                    {new Date(`${since}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                                  </span>
                                </span>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 text-xs"
                                  disabled={planned}
                                  title="Plan it from the freezer: nothing to buy"
                                  onClick={() => handleAddRecipe(recipe, true)}
                                >
                                  {planned ? "Planned" : "+ Plan"}
                                </Button>
                              </div>
                            )
                          })}
                          {fromFreezer.map(({ recipe, uses }) => (
                            <div key={recipe.id} className="flex items-center justify-between gap-2 text-sm">
                              <span className="min-w-0 truncate">
                                {recipe.image} {recipe.name}
                                <span className="text-xs text-muted-foreground"> · uses frozen {uses.join(", ")}</span>
                              </span>
                              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => handleAddRecipe(recipe)}>
                                + Add
                              </Button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {selectedRecipes.length === 0 ? (
                      <div className="text-center py-6">
                        <p className="text-muted-foreground mb-4">No recipes in {group.name} yet.</p>
                        <Button variant="outline" onClick={() => setSidebarOpen(true)}>
                          <span className="mr-2">+</span>
                          Add Recipes
                        </Button>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-4">
                        {orderedRecipes.map((recipeWithUseBy, index) => {
                          if (!recipeWithUseBy.recipe || !recipeWithUseBy.recipe.id) {
                            return null
                          }
                          const urgent = recipeWithUseBy.fromFreezer
                            ? []
                            : stockUseBy(recipeWithUseBy.recipe).filter((s) => daysUntil(s.use_by!) <= 4)
                          const defrost = recipeWithUseBy.fromFreezer
                            ? []
                            : defrostFor(recipeWithUseBy.recipe.ingredients, stock).map((s) => s.ingredient_key!)
                          const newSlot = index === 0 || orderedRecipes[index - 1].mealSlot !== recipeWithUseBy.mealSlot
                          const usedSlots = new Set(orderedRecipes.map((r) => r.mealSlot))

                          return (
                            <div key={recipeWithUseBy.recipe.id} className="space-y-2">
                            {newSlot && usedSlots.size > 1 && (
                              <h5 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground pt-2">
                                {MEAL_SLOT_LABEL[recipeWithUseBy.mealSlot] ?? recipeWithUseBy.mealSlot}
                              </h5>
                            )}
                            <div className={cn("border rounded-lg p-4 space-y-3", recipeWithUseBy.cookedAt && "opacity-60")}>
                              <div className="flex items-start gap-3">
                                <span className="text-2xl">{recipeWithUseBy.recipe.image || "🍽️"}</span>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-start justify-between gap-2">
                                    <h4 className="font-serif font-semibold text-lg leading-snug tracking-tight break-words">{recipeWithUseBy.recipe.name}</h4>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => handleRemoveRecipe(recipeWithUseBy.recipe.id)}
                                      className="h-6 w-6 p-0 text-muted-foreground hover:text-destructive flex-shrink-0"
                                    >
                                      ×
                                    </Button>
                                  </div>
                                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                                    {recipeWithUseBy.fromFreezer ? (
                                      <Badge variant="outline" className="text-xs border-sky-300" title="Eaten from the freezer: nothing to buy">
                                        ❄️ from freezer
                                      </Badge>
                                    ) : (
                                      <Badge variant="outline" className="text-xs">
                                        {recipeWithUseBy.recipe.cooking_time}m
                                      </Badge>
                                    )}
                                    {(() => {
                                      const portions = recipeWithUseBy.portions ?? recipeWithUseBy.recipe.servings ?? 4
                                      return (
                                        <div className="flex items-center rounded-md border h-6 text-xs" title="Portions this week">
                                          <button
                                            type="button"
                                            className="px-1.5 h-full hover:bg-muted rounded-l-md"
                                            onClick={() => handlePortionsChange(recipeWithUseBy.recipe, portions, -1)}
                                            aria-label="Fewer portions"
                                          >
                                            −
                                          </button>
                                          <span className={`px-1 ${recipeWithUseBy.portions ? "font-semibold" : ""}`}>🍽 {portions}</span>
                                          <button
                                            type="button"
                                            className="px-1.5 h-full hover:bg-muted rounded-r-md"
                                            onClick={() => handlePortionsChange(recipeWithUseBy.recipe, portions, 1)}
                                            aria-label="More portions"
                                          >
                                            +
                                          </button>
                                        </div>
                                      )
                                    })()}
                                    <select
                                      value={recipeWithUseBy.mealSlot}
                                      onChange={(e) =>
                                        handlePlannedChange(recipeWithUseBy.recipe, { mealSlot: e.target.value as MealSlot })
                                      }
                                      className="h-6 rounded-md border bg-background px-1 text-xs"
                                      aria-label="Meal"
                                    >
                                      {MEAL_SLOTS.map((slot) => (
                                        <option key={slot} value={slot}>
                                          {MEAL_SLOT_LABEL[slot]}
                                        </option>
                                      ))}
                                    </select>
                                    <div className="flex items-center rounded-md border h-6 text-xs" title="Times this week (e.g. the same lunch Monday to Friday)">
                                      <button
                                        type="button"
                                        className="px-1.5 h-full hover:bg-muted rounded-l-md"
                                        onClick={() =>
                                          recipeWithUseBy.times > 1 &&
                                          handlePlannedChange(recipeWithUseBy.recipe, { times: recipeWithUseBy.times - 1 })
                                        }
                                        aria-label="Fewer times"
                                      >
                                        −
                                      </button>
                                      <span className={`px-1 ${recipeWithUseBy.times > 1 ? "font-semibold" : ""}`}>
                                        ×{recipeWithUseBy.times}
                                      </span>
                                      <button
                                        type="button"
                                        className="px-1.5 h-full hover:bg-muted rounded-r-md"
                                        onClick={() =>
                                          recipeWithUseBy.times < 21 &&
                                          handlePlannedChange(recipeWithUseBy.recipe, { times: recipeWithUseBy.times + 1 })
                                        }
                                        aria-label="More times"
                                      >
                                        +
                                      </button>
                                    </div>
                                    {/* Mobile: Use native date input directly for better iOS/Chrome support */}
                                    {isMobile ? (
                                      <div className="relative">
                                        <input
                                          type="date"
                                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                          value={
                                            recipeWithUseBy.useByDate
                                              ? new Date(recipeWithUseBy.useByDate).toISOString().split("T")[0]
                                              : ""
                                          }
                                          onChange={(e) => {
                                            if (e.target.value) {
                                              handleDateChange(recipeWithUseBy.recipe.id, new Date(e.target.value + "T12:00:00"))
                                            }
                                          }}
                                        />
                                        <Button variant="outline" size="sm" className="h-6 text-xs bg-transparent pointer-events-none">
                                          📅{" "}
                                          {recipeWithUseBy.useByDate
                                            ? formatDate(new Date(recipeWithUseBy.useByDate))
                                            : "Set date"}
                                        </Button>
                                      </div>
                                    ) : (
                                      /* Desktop: Use Popover with Calendar */
                                      <Popover
                                        open={openDatePickerId === recipeWithUseBy.recipe.id}
                                        onOpenChange={(open) =>
                                          setOpenDatePickerId(open ? recipeWithUseBy.recipe.id : null)
                                        }
                                      >
                                        <PopoverTrigger asChild>
                                          <Button variant="outline" size="sm" className="h-6 text-xs bg-transparent">
                                            📅{" "}
                                            {recipeWithUseBy.useByDate
                                              ? formatDate(new Date(recipeWithUseBy.useByDate))
                                              : "Set date"}
                                          </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-auto p-0" align="start">
                                          <Calendar
                                            mode="single"
                                            selected={
                                              recipeWithUseBy.useByDate
                                                ? new Date(recipeWithUseBy.useByDate)
                                                : undefined
                                            }
                                            onSelect={(date) => handleDateChange(recipeWithUseBy.recipe.id, date)}
                                            initialFocus
                                          />
                                        </PopoverContent>
                                      </Popover>
                                    )}
                                  </div>
                                </div>
                              </div>
                              {urgent.length > 0 && !recipeWithUseBy.cookedAt && (
                                <p className="text-xs text-amber-700 dark:text-amber-500">
                                  Uses{" "}
                                  {urgent
                                    .slice(0, 3)
                                    .map((s) => `${s.ingredient_key} (use by ${shortDay(s.use_by!)})`)
                                    .join(", ")}
                                </p>
                              )}
                              {!recipeWithUseBy.cookedAt && (recipeWithUseBy.fromFreezer || defrost.length > 0) && (
                                <p className="text-xs text-sky-700 dark:text-sky-400">
                                  ❄️ Take {recipeWithUseBy.fromFreezer ? "it" : defrost.join(", ")} out of the freezer{" "}
                                  {nightBefore(recipeWithUseBy.useByDate)} to defrost
                                </p>
                              )}
                              {recipeWithUseBy.cookedAt && !recipeWithUseBy.fromFreezer && (
                                freezing?.recipeId === recipeWithUseBy.recipe.id ? (
                                  <div className="flex items-center gap-2 text-xs">
                                    <span>Portions into the freezer:</span>
                                    <div className="flex items-center rounded-md border h-7">
                                      <button
                                        type="button"
                                        className="px-2 h-full hover:bg-muted rounded-l-md"
                                        aria-label="Fewer portions"
                                        onClick={() => setFreezing({ ...freezing, portions: Math.max(1, freezing.portions - 1) })}
                                      >
                                        −
                                      </button>
                                      <span className="px-1 font-semibold">{freezing.portions}</span>
                                      <button
                                        type="button"
                                        className="px-2 h-full hover:bg-muted rounded-r-md"
                                        aria-label="More portions"
                                        onClick={() => setFreezing({ ...freezing, portions: Math.min(50, freezing.portions + 1) })}
                                      >
                                        +
                                      </button>
                                    </div>
                                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => freezeLeftovers(recipeWithUseBy.recipe, freezing.portions)}>
                                      Freeze
                                    </Button>
                                    <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setFreezing(null)}>
                                      Cancel
                                    </Button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    className="text-xs text-sky-700 dark:text-sky-400 underline-offset-2 hover:underline"
                                    onClick={() => setFreezing({ recipeId: recipeWithUseBy.recipe.id, portions: 2 })}
                                  >
                                    ❄️ Froze some leftovers?
                                  </button>
                                )
                              )}
                              <div className="flex gap-2">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="flex-1 text-xs bg-transparent"
                                  onClick={() => openCookingView(recipeWithUseBy.recipe)}
                                >
                                  <ChefHat className="h-3 w-3 mr-1" />
                                  Cook
                                </Button>
                                <Button
                                  variant={recipeWithUseBy.cookedAt ? "secondary" : "outline"}
                                  size="sm"
                                  className="text-xs"
                                  title={
                                    recipeWithUseBy.cookedAt
                                      ? "Mark as not eaten"
                                      : recipeWithUseBy.fromFreezer
                                        ? "Eaten: takes the portions out of the freezer"
                                        : "Cooked: takes what it used out of stock"
                                  }
                                  onClick={() =>
                                    handlePlannedChange(recipeWithUseBy.recipe, { cooked: !recipeWithUseBy.cookedAt })
                                  }
                                >
                                  {recipeWithUseBy.fromFreezer
                                    ? recipeWithUseBy.cookedAt
                                      ? "✓ Eaten"
                                      : "Eaten"
                                    : recipeWithUseBy.cookedAt
                                      ? "✓ Cooked"
                                      : "Cooked"}
                                </Button>
                              </div>
                            </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>
            ))}
          </Tabs>
        </div>
      </div>
    </div>
  )
}
