"use client"

import { useState, useEffect } from "react"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import type { Recipe } from "@/lib/types"

interface RecipeVersion {
  id: string
  created_at: string
  snapshot: {
    name: string
    cooking_time: number
    image: string
    ingredients: { item: string; amount: string; category: string }[]
    instructions: string[]
  }
}

interface RecipeHistorySheetProps {
  recipe: Recipe | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onRestore: (restored: Recipe) => void
}

function formatRelativeTime(dateStr: string) {
  const date = new Date(dateStr)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMins = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMs / 3600000)
  const diffDays = Math.floor(diffMs / 86400000)

  if (diffMins < 1) return "Just now"
  if (diffMins < 60) return `${diffMins}m ago`
  if (diffHours < 24) return `${diffHours}h ago`
  if (diffDays === 1) return "Yesterday"
  if (diffDays < 7) return `${diffDays} days ago`
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" })
}

function snapDiff(recipe: Recipe, snap: RecipeVersion["snapshot"]) {
  const origItems = new Set(recipe.ingredients.map((i) => i.item.toLowerCase()))
  const snapItems = new Set(snap.ingredients.map((i) => i.item.toLowerCase()))
  const added = snap.ingredients.filter((i) => !origItems.has(i.item.toLowerCase()))
  const removed = recipe.ingredients.filter((i) => !snapItems.has(i.item.toLowerCase()))
  const stepsChanged = snap.instructions.length !== recipe.instructions.length
  return { added, removed, stepsChanged, stepsCount: snap.instructions.length }
}

export function RecipeHistorySheet({ recipe, open, onOpenChange, onRestore }: RecipeHistorySheetProps) {
  const [versions, setVersions] = useState<RecipeVersion[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [restoringId, setRestoringId] = useState<string | null>(null)

  useEffect(() => {
    if (!open || !recipe) return
    setVersions([])
    setError(null)
    setLoading(true)

    fetch(`/api/recipes/${recipe.id}/versions`)
      .then(async (res) => {
        const json = await res.json()
        if (!res.ok || json.error) throw new Error(json.error ?? "Failed to load history")
        setVersions(json.data)
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [open, recipe])

  const handleRestore = async (version: RecipeVersion) => {
    if (!recipe) return
    setRestoringId(version.id)
    try {
      const res = await fetch(`/api/recipes/${recipe.id}/versions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ versionId: version.id }),
      })
      const json = await res.json()
      if (!res.ok || json.error) throw new Error(json.error ?? "Failed to restore")
      onRestore(json.data)
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to restore")
    } finally {
      setRestoringId(null)
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="h-[75vh] flex flex-col rounded-t-2xl px-0">
        <SheetHeader className="px-6 pb-3 border-b flex-shrink-0">
          <SheetTitle className="text-left">
            Version history — {recipe?.name}
          </SheetTitle>
          <p className="text-xs text-muted-foreground">
            Restoring a version saves your current recipe as a new version first.
          </p>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
          {loading && (
            <div className="flex flex-col items-center justify-center gap-3 h-32 text-muted-foreground">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              <p className="text-sm">Loading history…</p>
            </div>
          )}

          {error && !loading && (
            <p className="text-sm text-destructive text-center py-8">{error}</p>
          )}

          {!loading && versions.length === 0 && !error && (
            <div className="text-center py-12 text-muted-foreground">
              <p className="text-sm">No versions yet.</p>
              <p className="text-xs mt-1">Versions are saved automatically when you edit a recipe.</p>
            </div>
          )}

          {versions.map((version) => {
            const diff = recipe ? snapDiff(recipe, version.snapshot) : null
            const isRestoring = restoringId === version.id
            return (
              <div key={version.id} className="rounded-xl border bg-card p-4 space-y-2 shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium">{formatRelativeTime(version.created_at)}</p>
                    {version.snapshot.name !== recipe?.name && (
                      <p className="text-xs text-muted-foreground">"{version.snapshot.name}"</p>
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleRestore(version)}
                    disabled={isRestoring || restoringId !== null}
                    className="h-7 text-xs"
                  >
                    {isRestoring ? "Restoring…" : "Restore"}
                  </Button>
                </div>

                {diff && (
                  <div className="flex flex-wrap gap-1">
                    {diff.added.map((i) => (
                      <Badge key={i.item} className="bg-green-600 hover:bg-green-600 text-xs font-normal py-0">
                        +{i.item}
                      </Badge>
                    ))}
                    {diff.removed.map((i) => (
                      <Badge key={i.item} variant="destructive" className="text-xs font-normal py-0">
                        −{i.item}
                      </Badge>
                    ))}
                    {diff.stepsChanged && (
                      <Badge variant="secondary" className="text-xs font-normal py-0">
                        {diff.stepsCount} steps
                      </Badge>
                    )}
                    {diff.added.length === 0 && diff.removed.length === 0 && !diff.stepsChanged && (
                      <span className="text-xs text-muted-foreground">Minor changes</span>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </SheetContent>
    </Sheet>
  )
}
