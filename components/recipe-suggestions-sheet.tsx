"use client"

import { useState, useEffect, useRef } from "react"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Sparkles } from "@/components/icons"
import type { Recipe } from "@/lib/types"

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

function renderMarkdown(text: string) {
  return text
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/^- /gm, "• ")
    .replace(/\n{2,}/g, "</p><p>")
    .replace(/\n/g, "<br />")
}

function diffSummary(original: Recipe, updated: { ingredients: any[]; instructions: string[] }) {
  const origItems = new Set(original.ingredients.map((i) => i.item.toLowerCase()))
  const newItems = new Set(updated.ingredients.map((i: any) => i.item.toLowerCase()))
  const added = updated.ingredients.filter((i: any) => !origItems.has(i.item.toLowerCase()))
  const removed = original.ingredients.filter((i) => !newItems.has(i.item.toLowerCase()))
  const stepsChanged = updated.instructions.length !== original.instructions.length ||
    updated.instructions.some((s: string, i: number) => {
      const orig = original.instructions[i]
      return orig ? s !== (orig as any).instruction && s !== (orig as any) : true
    })
  return { added, removed, stepsChanged, stepsCount: updated.instructions.length }
}

export function RecipeSuggestionsSheet({ recipe, open, onOpenChange, onUpdateRecipe }: RecipeSuggestionsSheetProps) {
  const [suggestions, setSuggestions] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fetchCount, setFetchCount] = useState(0)
  const [userPrompt, setUserPrompt] = useState("")
  const [pendingUpdate, setPendingUpdate] = useState<any>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [applyLoading, setApplyLoading] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  // Reset state when sheet closes
  useEffect(() => {
    if (!open) {
      setPendingUpdate(null)
      setPreviewError(null)
      setUserPrompt("")
    }
  }, [open])

  useEffect(() => {
    if (!open || !recipe) return
    setSuggestions("")
    setError(null)
    setLoading(true)

    const controller = new AbortController()

    fetch("/api/recipes/suggest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipe, userPrompt: userPrompt || undefined }),
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) {
          const json = await res.json().catch(() => ({}))
          throw new Error(json.error ?? "Failed to get suggestions")
        }
        const reader = res.body!.getReader()
        const dec = new TextDecoder()
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          setSuggestions((prev) => prev + dec.decode(value))
          if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight
          }
        }
      })
      .catch((err) => {
        if (err.name !== "AbortError") {
          console.error("[suggestions]", err)
          setError(err.message ?? "Couldn't load suggestions. Please try again.")
        }
      })
      .finally(() => setLoading(false))

    return () => controller.abort()
  }, [open, recipe, fetchCount])

  const handlePreviewChanges = async () => {
    if (!recipe || !userPrompt.trim()) return
    setPreviewLoading(true)
    setPreviewError(null)
    setPendingUpdate(null)
    try {
      const res = await fetch("/api/recipes/apply-suggestion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipe, userPrompt }),
      })
      const json = await res.json()
      if (!res.ok || json.error) throw new Error(json.error ?? "Failed to preview changes")
      setPendingUpdate(json.data)
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : "Failed to preview changes")
    } finally {
      setPreviewLoading(false)
    }
  }

  const handleApply = async () => {
    if (!recipe || !pendingUpdate || !onUpdateRecipe) return
    setApplyLoading(true)
    try {
      await onUpdateRecipe(recipe.id, pendingUpdate)
      onOpenChange(false)
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : "Failed to update recipe")
    } finally {
      setApplyLoading(false)
    }
  }

  const diff = recipe && pendingUpdate ? diffSummary(recipe, pendingUpdate) : null

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="h-[85vh] flex flex-col rounded-t-2xl px-0">
        <SheetHeader className="px-6 pb-2 border-b flex-shrink-0">
          <SheetTitle className="flex items-center gap-2 text-left">
            <Sparkles className="h-5 w-5 text-primary" />
            Suggestions for {recipe?.name}
          </SheetTitle>
        </SheetHeader>

        <div ref={scrollRef} className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {loading && suggestions === "" && (
            <div className="flex flex-col items-center justify-center gap-3 h-32 text-muted-foreground">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              <p className="text-sm">Reviewing recipe…</p>
            </div>
          )}

          {error && (
            <div className="text-sm text-destructive text-center py-8">{error}</div>
          )}

          {suggestions && (
            <div
              className="prose prose-sm max-w-none text-foreground leading-relaxed space-y-3"
              dangerouslySetInnerHTML={{ __html: `<p>${renderMarkdown(suggestions)}</p>` }}
            />
          )}

          {/* Pending update preview */}
          {pendingUpdate && diff && (
            <div className="border rounded-xl p-4 space-y-3 bg-muted/40">
              <p className="text-sm font-semibold">Proposed changes</p>
              <div className="flex flex-wrap gap-2">
                {diff.added.map((i: any) => (
                  <Badge key={i.item} variant="default" className="bg-green-600 hover:bg-green-700 text-xs">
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
              {previewError && <p className="text-xs text-destructive">{previewError}</p>}
              <div className="flex gap-2">
                <Button size="sm" onClick={handleApply} disabled={applyLoading} className="flex-1">
                  {applyLoading ? "Applying…" : "Apply to recipe"}
                </Button>
                <Button size="sm" variant="outline" onClick={() => setPendingUpdate(null)} disabled={applyLoading}>
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Prompt + actions footer */}
        <div className="px-6 pb-6 pt-3 border-t flex-shrink-0 space-y-3">
          <Textarea
            placeholder="Request a specific change, e.g. 'add a side of fries' or 'make it vegetarian'…"
            value={userPrompt}
            onChange={(e) => setUserPrompt(e.target.value)}
            className="min-h-[72px] resize-none text-sm"
          />
          <div className="flex gap-2">
            {!loading && (
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => { setPendingUpdate(null); setFetchCount((c) => c + 1) }}
              >
                <Sparkles className="h-4 w-4 mr-2" />
                {suggestions ? "Regenerate" : "Get suggestions"}
              </Button>
            )}
            {onUpdateRecipe && userPrompt.trim() && !pendingUpdate && (
              <Button
                className="flex-1"
                onClick={handlePreviewChanges}
                disabled={previewLoading}
              >
                {previewLoading ? (
                  <>
                    <div className="h-4 w-4 mr-2 animate-spin rounded-full border-2 border-background border-t-transparent" />
                    Previewing…
                  </>
                ) : (
                  "Preview changes"
                )}
              </Button>
            )}
          </div>
          {previewError && !pendingUpdate && (
            <p className="text-xs text-destructive">{previewError}</p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
