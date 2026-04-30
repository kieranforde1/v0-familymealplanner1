"use client"

import { useState, useEffect, useRef } from "react"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Sparkles } from "@/components/icons"
import type { Recipe } from "@/lib/types"

interface RecipeSuggestionsSheetProps {
  recipe: Recipe | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

function renderMarkdown(text: string) {
  return text
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/^- /gm, "• ")
    .replace(/\n{2,}/g, "</p><p>")
    .replace(/\n/g, "<br />")
}

export function RecipeSuggestionsSheet({ recipe, open, onOpenChange }: RecipeSuggestionsSheetProps) {
  const [suggestions, setSuggestions] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fetchCount, setFetchCount] = useState(0)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open || !recipe) return
    setSuggestions("")
    setError(null)
    setLoading(true)

    const controller = new AbortController()

    fetch("/api/recipes/suggest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipe }),
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to get suggestions")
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
        if (err.name !== "AbortError") setError("Couldn't load suggestions. Please try again.")
      })
      .finally(() => setLoading(false))

    return () => controller.abort()
  }, [open, recipe, fetchCount])

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="h-[80vh] flex flex-col rounded-t-2xl px-0">
        <SheetHeader className="px-6 pb-2 border-b flex-shrink-0">
          <SheetTitle className="flex items-center gap-2 text-left">
            <Sparkles className="h-5 w-5 text-primary" />
            Suggestions for {recipe?.name}
          </SheetTitle>
        </SheetHeader>

        <div ref={scrollRef} className="flex-1 overflow-y-auto px-6 py-4">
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
        </div>

        {!loading && suggestions && (
          <div className="px-6 pb-6 pt-2 border-t flex-shrink-0">
            <Button
              variant="outline"
              className="w-full"
              onClick={() => setFetchCount((c) => c + 1)}
            >
              <Sparkles className="h-4 w-4 mr-2" />
              Regenerate
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
