"use client"

import type React from "react"
import { useShoppingLists } from "@/lib/hooks/use-shopping-lists"
import { usePantry } from "@/lib/hooks/use-pantry"
import { plannedPortions } from "@/lib/meals"
import { useRecipes } from "@/lib/hooks/use-recipes"
import { LoadingSpinner } from "@/components/loading-spinner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import { Sheet, SheetContent } from "@/components/ui/sheet"
import { useState, useEffect } from "react"
import { toast } from "@/hooks/use-toast"
import { Checkbox } from "@/components/ui/checkbox"
import type { Recipe } from "@/lib/types"
import { EditRecipeDialog } from "@/components/edit-recipe-dialog"
import { Edit } from "lucide-react"
import dynamic from "next/dynamic"
import { aggregateNeeds } from "@/lib/shopping/aggregate"
import { formatQuantity } from "@/lib/utils/quantity"

// Loaded on demand, like the dialogs in recipe-library.tsx
const OcadoBasket = dynamic(() => import("@/components/ocado-basket").then((m) => m.OcadoBasket), { ssr: false })
const QuickList = dynamic(() => import("@/components/quick-list").then((m) => m.QuickList), { ssr: false })

export function ShoppingList() {
  const { shoppingLists, loading: shoppingListsLoading, setInCart } = useShoppingLists()
  const { recipes, loading: recipesLoading, updateRecipe } = useRecipes()

  const {
    pantryItems,
    loading: pantryLoading,
    addPantryItem,
    removePantryItem,
    togglePantryItemChecked,
    isPantryItem,
  } = usePantry()
  const [newPantryItem, setNewPantryItem] = useState("")
  const [isAddingPantryItem, setIsAddingPantryItem] = useState(false)
  const [showPantryItems, setShowPantryItems] = useState(true)
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null)
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null)
  const [isRecipeSidebarOpen, setIsRecipeSidebarOpen] = useState(false)
  const [editingRecipeFromSidebar, setEditingRecipeFromSidebar] = useState<Recipe | null>(null)
  const [isOcadoOpen, setIsOcadoOpen] = useState(false)
  const [isQuickListOpen, setIsQuickListOpen] = useState(false)

  useEffect(() => {
    if (!selectedGroupId && shoppingLists.length > 0) {
      setSelectedGroupId(shoppingLists[0].id)
    }
  }, [selectedGroupId, shoppingLists])

  const selectedShoppingList = selectedGroupId
    ? shoppingLists.find((list) => list.id === selectedGroupId)
    : shoppingLists[0] || null

  // Ticks are stored on the list, so they show on every device
  const cartItems = new Set(selectedShoppingList?.inCart ?? [])

  const selectedRecipes =
    selectedShoppingList?.recipes.filter((r) => r.recipe && r.recipe.id && r.recipe.name && r.recipe.ingredients) || []


  // One entry per ingredient, with amounts from different recipes added up
  const generateShoppingListItems = () => {
    // Meals eaten from the freezer need nothing bought
    const valid = selectedRecipes.filter((r) => r.recipe && r.recipe.name && r.recipe.ingredients && !r.fromFreezer)
    const portions: Record<string, number> = {}
    for (const r of valid) {
      const wanted = plannedPortions(r.recipe.servings, r.portions, r.times)
      if (wanted) portions[r.recipe.name] = wanted
    }
    return aggregateNeeds(
      valid.map((r) => r.recipe),
      [],
      portions,
    ).map((need) => ({
      item: need.name,
      amount: need.display || "1",
      category: need.category || "Other",
      recipes: need.recipes,
      inCart: cartItems.has(need.name),
    }))
  }

  const shoppingListItems = generateShoppingListItems()

  const shoppingListByCategory = new Map<string, typeof shoppingListItems>()
  shoppingListItems.forEach((item) => {
    const category = item.category
    if (!shoppingListByCategory.has(category)) {
      shoppingListByCategory.set(category, [])
    }
    shoppingListByCategory.get(category)!.push(item)
  })

  const filteredShoppingListByCategory = new Map<string, typeof shoppingListItems>()

  if (showPantryItems) {
    for (const [category, items] of shoppingListByCategory.entries()) {
      filteredShoppingListByCategory.set(category, items)
    }
  } else {
    for (const [category, items] of shoppingListByCategory.entries()) {
      const filteredItems = items.filter((item) => !isPantryItem(item.item))
      if (filteredItems.length > 0) {
        filteredShoppingListByCategory.set(category, filteredItems)
      }
    }
  }

  const getFilteredTotalItems = () => {
    let total = 0
    for (const items of filteredShoppingListByCategory.values()) {
      total += items.length
    }
    return total
  }

  const getTotalItems = () => {
    return shoppingListItems.length
  }

  const getShoppingListTextForCopy = () => {
    let text = `Shopping List${selectedShoppingList ? ` - ${selectedShoppingList.name}` : ""}\n\n`
    for (const [category, items] of filteredShoppingListByCategory.entries()) {
      text += `${category}:\n`
      items.forEach((item) => {
        text += `- ${item.amount} ${item.item}\n`
      })
      text += "\n"
    }
    return text
  }

  const toggleCartItem = (itemName: string) => {
    if (!selectedShoppingList) return
    const next = new Set(cartItems)
    if (next.has(itemName)) next.delete(itemName)
    else next.add(itemName)
    setInCart(selectedShoppingList.id, Array.from(next)).catch(() =>
      toast({ title: "Couldn't save the tick", variant: "destructive" }),
    )
  }

  const handleAddPantryItem = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newPantryItem.trim()) return

    setIsAddingPantryItem(true)
    try {
      await addPantryItem(newPantryItem)
      setNewPantryItem("")
      toast({
        title: "Pantry item added",
        description: `${newPantryItem} has been added to your pantry.`,
      })
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to add pantry item",
        variant: "destructive",
      })
    } finally {
      setIsAddingPantryItem(false)
    }
  }

  const handleRemovePantryItem = async (itemId: string, itemName: string) => {
    try {
      await removePantryItem(itemId)
      toast({
        title: "Pantry item removed",
        description: `${itemName} has been removed from your pantry.`,
      })
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to remove pantry item",
        variant: "destructive",
      })
    }
  }

  const handleCopyShoppingList = async () => {
    try {
      await navigator.clipboard.writeText(getShoppingListTextForCopy())
      toast({
        title: "Shopping list copied",
        description: "The shopping list has been copied to your clipboard.",
      })
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to copy shopping list to clipboard.",
        variant: "destructive",
      })
    }
  }

  const handleAddToPantry = async (itemName: string) => {
    try {
      await addPantryItem(itemName)
      toast({
        title: "Added to pantry",
        description: `${itemName} has been added to your pantry.`,
      })
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to add to pantry",
        variant: "destructive",
      })
    }
  }

  const handleTogglePantryItem = async (itemId: string, itemName: string) => {
    try {
      await togglePantryItemChecked(itemId)
      const item = pantryItems.find((p) => p.id === itemId)
      const newState = item?.checked ? "unchecked" : "checked"
      toast({
        title: `Pantry item ${newState}`,
        description: `${itemName} has been ${newState} for shopping order.`,
      })
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to update pantry item",
        variant: "destructive",
      })
    }
  }

  const handleToggleCartItem = (itemName: string) => {
    toggleCartItem(itemName)
  }

  const handleRecipeClick = (recipeName: string) => {
    const recipe = recipes.find((r) => r.name === recipeName)
    if (recipe) {
      setSelectedRecipe(recipe)
      setIsRecipeSidebarOpen(true)
    }
  }

  const handleCloseRecipeSidebar = () => {
    setIsRecipeSidebarOpen(false)
    setSelectedRecipe(null)
  }

  if (pantryLoading || shoppingListsLoading || recipesLoading) return <LoadingSpinner />

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 className="text-2xl sm:text-3xl font-serif font-bold tracking-tight">Shopping List</h2>
        <div className="flex gap-2 flex-wrap">
          <Button variant="outline" onClick={() => setIsQuickListOpen(true)} title="Paste a shopping note, or check your Ocado basket">
            <span className="mr-2">📝</span>
            Paste a list
          </Button>
          {getTotalItems() > 0 && (
            <Button variant="outline" onClick={() => setIsOcadoOpen(true)}>
              <span className="mr-2">🛍️</span>
              Ocado basket
            </Button>
          )}
          {getTotalItems() > 0 && (
            <Button onClick={handleCopyShoppingList}>
              <span className="mr-2">📋</span>
              Copy List
            </Button>
          )}
        </div>
      </div>

      {shoppingLists.length > 1 && (
        <Card>
          <CardHeader>
            <CardTitle>Select Recipe Group</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {shoppingLists.map((group) => (
                <Button
                  key={group.id}
                  variant={selectedGroupId === group.id ? "default" : "outline"}
                  size="sm"
                  onClick={() => setSelectedGroupId(group.id)}
                  className="relative"
                >
                  {group.name}
                  <Badge variant="secondary" className="ml-2 text-xs">
                    {group.recipes.length}
                  </Badge>
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {getTotalItems() === 0 ? (
        <Card>
          <CardContent className="text-center py-8">
            <div className="text-6xl mb-4">🛒</div>
            <p className="text-muted-foreground mb-4">
              {selectedShoppingList
                ? `No ingredients needed for ${selectedShoppingList.name}.`
                : "No ingredients needed for your meal plan."}
            </p>
            <p className="text-sm text-muted-foreground mb-4">
              Select recipes in your weekly meal plan to generate a shopping list.
            </p>
            <Button variant="outline" onClick={() => (window.location.hash = "planning")}>
              Go to Meal Planning
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2">
                    <span className="text-xl">🛒</span>
                    {selectedShoppingList ? `${selectedShoppingList.name} Shopping List` : "Shopping List"} (
                    {getFilteredTotalItems()} items)
                  </CardTitle>
                  <div className="flex items-center gap-2">
                    <Button
                      variant={showPantryItems ? "default" : "outline"}
                      size="sm"
                      onClick={() => setShowPantryItems(!showPantryItems)}
                      className="text-xs"
                    >
                      <span className="mr-1">🔍</span>
                      {showPantryItems ? "Hide" : "Show"} Pantry Items
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {getFilteredTotalItems() === 0 ? (
                  <p className="text-muted-foreground text-center py-6">
                    {showPantryItems
                      ? "No ingredients needed for your selected meals."
                      : "All ingredients are in your pantry! No shopping needed."}
                  </p>
                ) : (
                  <div className="space-y-6">
                    {Array.from(filteredShoppingListByCategory.entries()).map(([category, items]) => (
                      <div key={category}>
                        <h4 className="font-semibold text-sm uppercase tracking-wide text-muted-foreground mb-4">
                          {category}
                        </h4>
                        <div className="space-y-2">
                          {items.map((item, index) => (
                            <div
                              key={index}
                              className="flex items-start justify-between p-2 bg-muted/50 rounded-lg gap-3"
                            >
                              <div className="flex items-start gap-2 flex-1 min-w-0">
                                <Checkbox
                                  checked={cartItems.has(item.item)}
                                  onCheckedChange={() => handleToggleCartItem(item.item)}
                                  className="mt-0.5 h-4 w-4"
                                />
                                <div className="flex-1 min-w-0">
                                  <div
                                    className={`font-medium text-sm ${(cartItems.has(item.item) || isPantryItem(item.item)) ? "line-through text-muted-foreground" : ""}`}
                                  >
                                    {item.item}
                                  </div>
                                  <div
                                    className={`text-xs text-muted-foreground ${(cartItems.has(item.item) || isPantryItem(item.item)) ? "line-through" : ""}`}
                                  >
                                    {item.amount}
                                  </div>
                                  <div className="flex flex-wrap gap-1 mt-1 max-w-full">
                                    {item.recipes.map((recipe, recipeIndex) => (
                                      <Badge
                                        key={recipeIndex}
                                        variant="outline"
                                        className="text-xs text-left cursor-pointer hover:bg-primary/10 transition-colors"
                                        onClick={() => handleRecipeClick(recipe)}
                                      >
                                        {recipe}
                                      </Badge>
                                    ))}
                                  </div>
                                </div>
                              </div>
                              <div className="flex-shrink-0 w-32">
                                {isPantryItem(item.item) ? (
                                  <Badge variant="secondary" className="text-xs w-full justify-center">
                                    <span className="mr-1">📦</span>
                                    In Pantry
                                  </Badge>
                                ) : (
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => handleAddToPantry(item.item)}
                                    className="text-xs h-7 w-full bg-background border hover:bg-muted"
                                  >
                                    <span className="mr-1">📦</span>
                                    Add to Pantry
                                  </Button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <span className="text-xl">📦</span>
                  Pantry Items ({pantryItems.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <form onSubmit={handleAddPantryItem} className="flex gap-2">
                  <Input
                    placeholder="Add pantry item..."
                    value={newPantryItem}
                    onChange={(e) => setNewPantryItem(e.target.value)}
                    className="flex-1"
                  />
                  <Button type="submit" size="sm" disabled={isAddingPantryItem}>
                    <span>+</span>
                  </Button>
                </form>

                <Separator />

                <div className="space-y-1.5 max-h-64 overflow-y-auto">
                  {!pantryItems || pantryItems.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-4">
                      No pantry items yet. Add items you already have at home.
                    </p>
                  ) : (
                    pantryItems.map((item) => (
                      <div key={item.id} className="flex items-center gap-2 p-1.5 bg-muted/30 rounded">
                        <Checkbox
                          checked={item.checked || false}
                          onCheckedChange={() => handleTogglePantryItem(item.id, item.item)}
                          className="flex-shrink-0"
                        />
                        <span
                          className={`text-sm capitalize flex-1 ${item.checked ? "line-through text-muted-foreground" : ""}`}
                        >
                          {item.item}
                          {item.qty != null && item.unit && (
                            <span className="ml-1 text-xs text-muted-foreground normal-case">
                              · {formatQuantity({ qty: Number(item.qty), unit: item.unit })}
                            </span>
                          )}
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemovePantryItem(item.id, item.item)}
                          className="h-6 w-6 p-0 flex-shrink-0"
                        >
                          <span className="text-sm">×</span>
                        </Button>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* Recipe Sidebar */}
      <Sheet open={isRecipeSidebarOpen} onOpenChange={setIsRecipeSidebarOpen}>
        <SheetContent className="w-full sm:max-w-md overflow-y-auto p-4">
          {selectedRecipe && (
            <div className="space-y-3">
              <div className="pb-1 border-b">
                <div className="flex items-start justify-between gap-1.5">
                  <div className="flex items-start gap-1.5 flex-1">
                    <span className="text-base flex-shrink-0">{selectedRecipe.image}</span>
                    <div className="flex-1 min-w-0">
                      <h2 className="font-serif font-semibold text-sm leading-tight">{selectedRecipe.name}</h2>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground mt-1">
                        <span>⏱️ {selectedRecipe.cooking_time}min</span>
                      </div>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setEditingRecipeFromSidebar(selectedRecipe)}
                    className="h-7 w-7 p-0 flex-shrink-0"
                  >
                    <Edit size={14} />
                  </Button>
                </div>
              </div>

              <div>
                <h3 className="font-semibold text-xs uppercase tracking-wide text-muted-foreground mb-1">
                  Ingredients
                </h3>
                <div className="space-y-1">
                  {selectedRecipe.ingredients.map((ingredient, index) => (
                    <div key={index} className="flex items-baseline gap-2 text-xs leading-tight">
                      <span className="text-primary text-xs">●</span>
                      <span className="font-medium min-w-[3rem]">{ingredient.amount}</span>
                      <span className="flex-1">{ingredient.item}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-1 border-t">
                <h3 className="font-semibold text-xs uppercase tracking-wide text-muted-foreground mb-1">
                  Instructions
                </h3>
                <div className="space-y-2">
                  {selectedRecipe.instructions.map((instruction, index) => (
                    <div key={index} className="flex gap-2">
                      <div className="flex-shrink-0 w-4 h-4 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold mt-0.5">
                        {index + 1}
                      </div>
                      <p className="text-xs leading-snug flex-1">
                        {typeof instruction === "string" ? instruction : instruction.instruction}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {isQuickListOpen && <QuickList open={isQuickListOpen} onOpenChange={setIsQuickListOpen} />}

      {isOcadoOpen && (
        <OcadoBasket
          open={isOcadoOpen}
          onOpenChange={setIsOcadoOpen}
          shoppingListId={selectedShoppingList?.id ?? null}
          shoppingListName={selectedShoppingList?.name}
        />
      )}

      {/* Edit recipe dialog for sidebar editing */}
      {editingRecipeFromSidebar && (
        <EditRecipeDialog
          recipe={editingRecipeFromSidebar}
          onUpdateRecipe={updateRecipe}
          open={!!editingRecipeFromSidebar}
          onOpenChange={(open) => {
            if (!open) {
              setEditingRecipeFromSidebar(null)
            }
          }}
        />
      )}
    </div>
  )
}
