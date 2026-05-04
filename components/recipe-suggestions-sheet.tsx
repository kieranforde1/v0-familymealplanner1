"use client"

import { useState, useEffect } from "react"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Sparkles } from "@/components/icons"
import type { Recipe } from "@/lib/types"

interface Suggestion {
  title: string
  summary: string
  name: string
  cooking_time: number
  image: string
  ingredients: { item: string; amount: string; category: string }[]
  instructions: string[]
}

interface RecipeSuggestionsSheetProps {
  recipe: Recipe | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onUpdateRecipe?: (recipeId: string, data: {
    name: string
    cooking_time: number
    image: string
    ingredients: { item: string; amount: string; category: string }[]
    instructions: string[]
  }) => Promise<void>
}

function diffSummary(original: Recipe, updated: Suggestion) {
  const origItems = new Set(original.ingredients.map((i) => i.item.toLowerCase()))
  const newItems = new Set(updated.ingredients.map((i) => i.item.toLowerCase()))
  const added = updated.ingredients.filter((i) => !origItems.has(i.item.toLowerCase()))
  const removed = original.ingredients.filter((i) => !newItems.has(i.item.toLowerCase()))
  const stepsChanged = updated.instructions.length !== original.instructions.length
  return { added, removed, stepsChanged, stepsCount: updated.instructions.length }
}

export function RecipeSuggestionsSheet({ recipe, open, onOpenChange, onUpdateRecipe }: RecipeSuggestionsSheetProps) {
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [customPrompt, setCustomPrompt] = useState("")
  const [applyingIndex, setApplyingIndex] = useState<number | null>(null)
  const [customLoading, setCustomLoading] = useState(false)
  const [customError, setCustomError] = useState<string | null>(null)

  // Fetch suggestions when sheet opens
  useEffect(() => {
    if (!open || !recipe) return
    setSuggestions([])
    setError(null)
    setLoading(true)

    fetch("/api/recipes/suggest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipe }),
    })
      .then(async (res) => {
        const json = await res.json()
        if (!res.ok || json.error) throw new Error(json.error ?? "Failed to get suggestions")
        setSuggestions(json.data)
      })
      .catch((err) => {
        console.error("[suggestions]", err)
        setError(err.message ?? "Couldn't load suggestions. Please try again.")
      })
      .finally(() => setLoading(false))
  }, [open, recipe])

  // Reset on close
  useEffect(() => {
    if (!open) {
      setCustomPrompt("")
      setCustomError(null)
    }
  }, [open])

  const handleApply = async (suggestion: Suggestion, index: number) => {
    if (!recipe || !onUpdateRecipe) return
    setApplyingIndex(index)
    try {
      await onUpdateRecipe(recipe.id, suggestion)
      onOpenChange(false)
    } catch (err) {
      console.error("[suggestions] apply error", err)
    } finally {
      setApplyingIndex(null)
    }
  }

  const handleCustomRequest = async () => {
    if (!recipe || !customPrompt.trim()) return
    setCustomLoading(true)
    setCustomError(null)
    try {
      const res = await fetch("/api/recipes/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipe, userPrompt: customPrompt }),
      })
      const json = await res.json()
      if (!res.ok || json.error) throw new Error(json.error ?? "Failed to get suggestion")
      // Replace suggestions with the custom result
      setSuggestions(json.data)
      setCustomPrompt("")
    } catch (err) {
      setCustomError(err instanceof Error ? err.message : "Failed to generate suggestion")
    } finally {
      setCustomLoading(false)
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="h-[85vh] flex flex-col rounded-t-2xl px-0">
        <SheetHeader className="px-6 pb-3 border-b flex-shrink-0">
          <SheetTitle className="flex items-center gap-2 text-left">
            <Sparkles className="h-5 w-5 text-primary" />
            Improve {recipe?.name}
          </SheetTitle>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
          {/* Loading skeleton */}
          {loading && (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="rounded-xl border p-4 space-y-2 animate-pulse">
                  <div className="h-4 bg-muted rounded w-1/3" />
                  <div className="h-3 bg-muted rounded w-3/4" />
                  <div className="flex gap-1.5 pt-1">
                    <div className="h-5 bg-muted rounded-full w-16" />
                    <div className="h-5 bg-muted rounded-full w-20" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Error state */}
          {error && !loading && (
            <div className="text-sm text-destructive text-center py-8">{error}</div>
          )}

          {/* Suggestion cards */}
          {!loading && suggestions.map((suggestion, index) => {
            const diff = recipe ? diffSummary(recipe, suggestion) : null
            const isApplying = applyingIndex === index
            return (
              <div
                key={index}
                className="rounded-xl border bg-card p-4 space-y-3 shadow-sm"
              >
                <div>
                  <p className="font-semibold text-sm">{suggestion.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{suggestion.summary}</p>
                </div>

                {diff && (
                  <div className="flex flex-wrap gap-1.5">
                    {diff.added.map((i) => (
                      <Badge key={i.item} className="bg-green-600 hover:bg-green-700 text-xs font-normal">
                        + {i.item}
                      </Badge>
                    ))}
                    {diff.removed.map((i) => (
                      <Badge key={i.item} variant="destructive" className="text-xs font-normal">
                        − {i.item}
                      </Badge>
                    ))}
                    {diff.stepsChanged && (
                      <Badge variant="secondary" className="text-xs font-normal">
                        {diff.stepsCount} steps
                      </Badge>
                    )}
                    {diff.added.length === 0 && diff.removed.length === 0 && !diff.stepsChanged && (
                      <span className="text-xs text-muted-foreground">Minor wording updates</span>
                    )}
                  </div>
                )}

                {onUpdateRecipe && (
                  <Button
                    size="sm"
                    className="w-full h-8"
                    onClick={() => handleApply(suggestion, index)}
                    disabled={isApplying || applyingIndex !== null}
                  >
                    {isApplying ? (
                      <>
                        <div className="h-3.5 w-3.5 mr-2 animate-spin rounded-full border-2 border-background border-t-transparent" />
                        Applying…
                      </>
                    ) : (
                      "Apply this change"
                    )}
                  </Button>
                )}
              </div>
            )
          })}
        </div>

        {/* Custom request footer */}
        <div className="px-6 pb-6 pt-3 border-t flex-shrink-0 space-y-2">
          <div className="flex gap-2">
            <Textarea
              placeholder="Request a specific change… e.g. 'make it gluten-free'"
              value={customPrompt}
              onChange={(e) => { setCustomPrompt(e.target.value); setCustomError(null) }}
              className="min-h-[44px] max-h-[88px] resize-none text-sm"
              rows={1}
            />
            <Button
              size="sm"
              onClick={handleCustomRequest}
              disabled={!customPrompt.trim() || customLoading || loading}
              className="flex-shrink-0 self-end h-9 px-3"
            >
              {customLoading ? (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-background border-t-transparent" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
            </Button>
          </div>
          {customError && <p className="text-xs text-destructive">{customError}</p>}
        </div>
      </SheetContent>
    </Sheet>
  )
}
