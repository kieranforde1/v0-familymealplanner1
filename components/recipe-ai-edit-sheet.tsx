"use client"

import { useState } from "react"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Sparkles } from "@/components/icons"
import type { Recipe } from "@/lib/types"

interface RecipeAiEditSheetProps {
  recipe: Recipe | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSave: (recipeId: string, data: {
    name: string
    cooking_time: number
    image: string
    ingredients: { item: string; amount: string; category: string }[]
    instructions: string[]
  }) => Promise<void>
}

const EXAMPLE_PROMPTS = [
  "Make it dairy-free",
  "Make it vegetarian",
  "Add more spice",
  "Halve the quantities",
  "Add a gluten-free option",
  "Simplify the steps",
]

function diffSummary(original: Recipe, updated: { ingredients: any[]; instructions: string[] }) {
  const origItems = new Set(original.ingredients.map((i) => i.item.toLowerCase()))
  const newItems = new Set(updated.ingredients.map((i: any) => i.item.toLowerCase()))
  const added = updated.ingredients.filter((i: any) => !origItems.has(i.item.toLowerCase()))
  const removed = original.ingredients.filter((i) => !newItems.has(i.item.toLowerCase()))
  const stepsChanged =
    updated.instructions.length !== original.instructions.length ||
    updated.instructions.some((s: string, i: number) => {
      const orig = original.instructions[i]
      return orig ? s !== (orig as any).instruction && s !== (orig as any) : true
    })
  return { added, removed, stepsChanged, stepsCount: updated.instructions.length }
}

export function RecipeAiEditSheet({ recipe, open, onOpenChange, onSave }: RecipeAiEditSheetProps) {
  const [prompt, setPrompt] = useState("")
  const [pendingUpdate, setPendingUpdate] = useState<any>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [saveLoading, setSaveLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setPrompt("")
      setPendingUpdate(null)
      setError(null)
    }
    onOpenChange(next)
  }

  const handlePreview = async () => {
    if (!recipe || !prompt.trim()) return
    setPreviewLoading(true)
    setError(null)
    setPendingUpdate(null)
    try {
      const res = await fetch("/api/recipes/apply-suggestion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipe, userPrompt: prompt }),
      })
      const json = await res.json()
      if (!res.ok || json.error) throw new Error(json.error ?? "Failed to preview changes")
      setPendingUpdate(json.data)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to preview changes")
    } finally {
      setPreviewLoading(false)
    }
  }

  const handleSave = async () => {
    if (!recipe || !pendingUpdate) return
    setSaveLoading(true)
    try {
      await onSave(recipe.id, pendingUpdate)
      handleOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save recipe")
    } finally {
      setSaveLoading(false)
    }
  }

  const diff = recipe && pendingUpdate ? diffSummary(recipe, pendingUpdate) : null

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent side="bottom" className="h-[80vh] flex flex-col rounded-t-2xl px-0">
        <SheetHeader className="px-6 pb-3 border-b flex-shrink-0">
          <SheetTitle className="flex items-center gap-2 text-left">
            <Sparkles className="h-5 w-5 text-primary" />
            Edit with AI — {recipe?.name}
          </SheetTitle>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {/* Prompt input */}
          <div className="space-y-2">
            <Textarea
              placeholder="What would you like to change? e.g. 'make it dairy-free', 'halve the quantities', 'add more spice'…"
              value={prompt}
              onChange={(e) => { setPrompt(e.target.value); setPendingUpdate(null); setError(null) }}
              className="min-h-[88px] resize-none text-sm"
              autoFocus
            />
            {/* Example chips */}
            <div className="flex flex-wrap gap-1.5">
              {EXAMPLE_PROMPTS.map((p) => (
                <button
                  key={p}
                  onClick={() => { setPrompt(p); setPendingUpdate(null); setError(null) }}
                  className="text-xs px-2.5 py-1 rounded-full border border-border bg-muted/50 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {/* Error */}
          {error && (
            <p className="text-sm text-destructive">{error}</p>
          )}

          {/* Diff preview */}
          {pendingUpdate && diff && (
            <div className="border rounded-xl p-4 space-y-3 bg-muted/40">
              <p className="text-sm font-semibold">Proposed changes</p>
              <div className="flex flex-wrap gap-2">
                {diff.added.map((i: any) => (
                  <Badge key={i.item} className="bg-green-600 hover:bg-green-700 text-xs">
                    + {i.item}
                  </Badge>
                ))}
                {diff.removed.map((i) => (
                  <Badge key={i.item} variant="destructive" className="text-xs">
                    − {i.item}
                  </Badge>
                ))}
                {diff.stepsChanged && (
                  <Badge variant="secondary" className="text-xs">
                    {diff.stepsCount} steps
                  </Badge>
                )}
                {diff.added.length === 0 && diff.removed.length === 0 && !diff.stepsChanged && (
                  <span className="text-sm text-muted-foreground">Minor wording updates only</span>
                )}
              </div>
              {pendingUpdate.name !== recipe?.name && (
                <p className="text-xs text-muted-foreground">
                  Name: <span className="line-through">{recipe?.name}</span> → <strong>{pendingUpdate.name}</strong>
                </p>
              )}
              {pendingUpdate.cooking_time !== recipe?.cooking_time && (
                <p className="text-xs text-muted-foreground">
                  Time: <span className="line-through">{recipe?.cooking_time} min</span> → <strong>{pendingUpdate.cooking_time} min</strong>
                </p>
              )}
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="px-6 pb-6 pt-3 border-t flex-shrink-0 space-y-2">
          {!pendingUpdate ? (
            <Button
              className="w-full"
              onClick={handlePreview}
              disabled={!prompt.trim() || previewLoading}
            >
              {previewLoading ? (
                <>
                  <div className="h-4 w-4 mr-2 animate-spin rounded-full border-2 border-background border-t-transparent" />
                  Previewing changes…
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4 mr-2" />
                  Preview changes
                </>
              )}
            </Button>
          ) : (
            <div className="flex gap-2">
              <Button className="flex-1" onClick={handleSave} disabled={saveLoading}>
                {saveLoading ? "Saving…" : "Save to recipe"}
              </Button>
              <Button variant="outline" onClick={() => { setPendingUpdate(null); setError(null) }} disabled={saveLoading}>
                Try again
              </Button>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
