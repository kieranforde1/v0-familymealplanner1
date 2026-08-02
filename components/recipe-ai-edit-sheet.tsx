"use client"

import { useEffect, useRef, useState } from "react"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Sparkles } from "@/components/icons"
import { ChevronDownIcon as ChevronDown, ChevronUpIcon as ChevronUp } from "@/components/ui/icons"
import type { Recipe } from "@/lib/types"

type RecipeData = {
  name: string
  cooking_time: number
  image: string
  ingredients: { item: string; amount: string; category: string }[]
  instructions: string[]
}

type ChatMessage =
  | { role: "user"; content: string }
  | { role: "assistant"; recipe: RecipeData; loading?: false }
  | { role: "assistant-loading" }

interface RecipeAiEditSheetProps {
  recipe: Recipe | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSave: (recipeId: string, data: RecipeData) => Promise<void>
}

const EXAMPLE_PROMPTS = [
  "Make it dairy-free",
  "Make it vegetarian",
  "Add more spice",
  "Halve the quantities",
  "Gluten-free option",
  "Simplify the steps",
]

function diffIngredients(original: Recipe, updated: RecipeData) {
  const origItems = new Set(original.ingredients.map((i) => i.item.toLowerCase()))
  const newItems = new Set(updated.ingredients.map((i) => i.item.toLowerCase()))
  const added = new Set(updated.ingredients.filter((i) => !origItems.has(i.item.toLowerCase())).map((i) => i.item.toLowerCase()))
  const removed = new Set(original.ingredients.filter((i) => !newItems.has(i.item.toLowerCase())).map((i) => i.item.toLowerCase()))
  return { added, removed }
}

function RecipeCard({
  recipe,
  original,
  isSaving,
  onSave,
  isLatest,
}: {
  recipe: RecipeData
  original: Recipe
  isSaving: boolean
  onSave: () => void
  isLatest: boolean
}) {
  const [showSteps, setShowSteps] = useState(false)
  const { added, removed } = diffIngredients(original, recipe)
  const stepsChanged = recipe.instructions.length !== original.instructions.length

  return (
    <div className="rounded-2xl border bg-background shadow-sm overflow-hidden">
      {/* Recipe header */}
      <div className="bg-primary/8 px-4 py-3 border-b">
        <div className="flex items-center justify-between gap-2">
          <span className="font-serif font-semibold text-sm leading-tight">
            {recipe.image} {recipe.name}
          </span>
          <span className="text-xs text-muted-foreground whitespace-nowrap shrink-0">
            ⏱ {recipe.cooking_time} min
          </span>
        </div>
        {/* Change summary badges */}
        {(added.size > 0 || removed.size > 0 || stepsChanged) && (
          <div className="flex flex-wrap gap-1 mt-2">
            {[...added].map((item) => (
              <Badge key={item} className="bg-green-600 hover:bg-green-700 text-xs font-normal px-1.5 py-0">
                + {item}
              </Badge>
            ))}
            {[...removed].map((item) => (
              <Badge key={item} variant="destructive" className="text-xs font-normal px-1.5 py-0">
                − {item}
              </Badge>
            ))}
            {stepsChanged && (
              <Badge variant="secondary" className="text-xs font-normal px-1.5 py-0">
                {recipe.instructions.length} steps
              </Badge>
            )}
          </div>
        )}
      </div>

      {/* Ingredients */}
      <div className="px-4 py-3 border-b">
        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
          Ingredients
        </p>
        <ul className="space-y-1">
          {recipe.ingredients.map((ing, i) => {
            const isAdded = added.has(ing.item.toLowerCase())
            const isRemoved = removed.has(ing.item.toLowerCase())
            return (
              <li
                key={i}
                className={`text-xs flex justify-between gap-2 ${
                  isAdded ? "text-green-700 font-medium" : isRemoved ? "text-destructive line-through opacity-60" : "text-foreground"
                }`}
              >
                <span>{ing.item}</span>
                <span className="text-muted-foreground shrink-0">{ing.amount}</span>
              </li>
            )
          })}
          {/* Show removed ingredients that aren't in the new list */}
          {original.ingredients
            .filter((i) => removed.has(i.item.toLowerCase()))
            .map((ing, i) => (
              <li key={`removed-${i}`} className="text-xs flex justify-between gap-2 text-destructive line-through opacity-60">
                <span>{ing.item}</span>
                <span className="text-muted-foreground shrink-0">{ing.amount}</span>
              </li>
            ))}
        </ul>
      </div>

      {/* Instructions toggle */}
      <button
        type="button"
        className="w-full px-4 py-2.5 flex items-center justify-between text-xs text-muted-foreground hover:bg-muted/30 transition-colors"
        onClick={() => setShowSteps((v) => !v)}
      >
        <span className="font-medium">{recipe.instructions.length} steps</span>
        {showSteps ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </button>

      {showSteps && (
        <ol className="px-4 pb-3 space-y-2 border-t">
          {recipe.instructions.map((step, i) => (
            <li key={i} className="text-xs flex gap-2 pt-2">
              <span className="shrink-0 w-5 h-5 rounded-full bg-accent text-accent-foreground flex items-center justify-center text-[10px] font-bold">
                {i + 1}
              </span>
              <span className="leading-relaxed">{step}</span>
            </li>
          ))}
        </ol>
      )}

      {/* Save button — only on latest assistant message */}
      {isLatest && (
        <div className="px-4 pb-4 pt-2 border-t bg-muted/20">
          <Button
            size="sm"
            className="w-full h-9 bg-primary text-primary-foreground hover:bg-primary/90 font-semibold"
            onClick={onSave}
            disabled={isSaving}
          >
            {isSaving ? (
              <>
                <div className="mr-2 h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />
                Saving…
              </>
            ) : (
              "Save this version"
            )}
          </Button>
        </div>
      )}
    </div>
  )
}

export function RecipeAiEditSheet({ recipe, open, onOpenChange, onSave }: RecipeAiEditSheetProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const [saveLoading, setSaveLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastPrompt, setLastPrompt] = useState<string | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  // Scroll to bottom when messages update
  useEffect(() => {
    if (messages.length > 0) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" })
    }
  }, [messages])

  // Reset on close
  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setMessages([])
      setInput("")
      setError(null)
    }
    onOpenChange(next)
  }

  // The recipe to pass to the API is always the latest AI-generated version
  const latestRecipe: Recipe | null = (() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i]
      if (m.role === "assistant") return m.recipe as unknown as Recipe
    }
    return recipe
  })()

  const latestAssistantIndex = (() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === "assistant") return i
    }
    return -1
  })()

  const handleSend = async (overridePrompt?: string) => {
    const text = (overridePrompt ?? input).trim()
    if (!text || loading || !recipe) return

    const userMsg: ChatMessage = { role: "user", content: text }
    const withUser = [...messages, userMsg, { role: "assistant-loading" } as ChatMessage]
    setMessages(withUser)
    setInput("")
    setLastPrompt(text)
    setLoading(true)
    setError(null)

    try {
      // Build conversation history for the API (user/assistant pairs, excluding loading placeholder)
      const history = messages
        .filter((m) => m.role === "user" || m.role === "assistant")
        .map((m) => ({
          role: m.role as "user" | "assistant",
          content: m.role === "user" ? (m as any).content : JSON.stringify((m as any).recipe),
        }))

      const res = await fetch("/api/recipes/apply-suggestion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipe: latestRecipe,
          userPrompt: text,
          history,
        }),
        signal: AbortSignal.timeout(45_000),
      })
      const json = await res.json()
      if (!res.ok || json.error) throw new Error(json.error ?? "Failed to update recipe")

      setMessages((prev) => [
        ...prev.filter((m) => m.role !== "assistant-loading"),
        { role: "assistant", recipe: json.data },
      ])
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.role !== "assistant-loading"))
      const raw = err instanceof Error ? err.message : "Something went wrong"
      const friendly =
        raw.toLowerCase().includes("load failed") || raw.toLowerCase().includes("timeout") || raw.toLowerCase().includes("abort")
          ? "Request timed out — please try again."
          : raw
      setError(friendly)
    } finally {
      setLoading(false)
      // Re-focus input
      setTimeout(() => inputRef.current?.focus(), 50)
    }
  }

  const handleSave = async () => {
    if (!recipe || latestAssistantIndex < 0) return
    const m = messages[latestAssistantIndex]
    if (m.role !== "assistant") return
    setSaveLoading(true)
    try {
      await onSave(recipe.id, m.recipe)
      handleOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save")
    } finally {
      setSaveLoading(false)
    }
  }

  const hasMessages = messages.length > 0

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent
        side="bottom"
        className="flex h-[92dvh] max-h-[92dvh] flex-col rounded-t-2xl px-0 gap-0"
      >
        <SheetHeader className="flex-shrink-0 border-b px-5 py-3">
          <SheetTitle className="flex items-center gap-2 text-left text-base">
            <Sparkles className="h-4 w-4 text-primary" />
            AI Edit — {recipe?.name}
          </SheetTitle>
        </SheetHeader>

        {/* Chat thread */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {/* Prompt chips — only shown before first message */}
          {!hasMessages && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Describe a change and I'll show you the updated recipe. You can keep refining before saving.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {EXAMPLE_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => handleSend(p)}
                    className="rounded-full border border-border bg-muted/50 px-3 py-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg, i) => {
            if (msg.role === "user") {
              return (
                <div key={i} className="flex justify-end">
                  <div className="max-w-[80%] rounded-2xl rounded-tr-sm bg-primary px-4 py-2.5">
                    <p className="text-sm text-primary-foreground">{msg.content}</p>
                  </div>
                </div>
              )
            }

            if (msg.role === "assistant-loading") {
              return (
                <div key={i} className="flex justify-start">
                  <div className="rounded-2xl rounded-tl-sm border bg-muted/40 px-4 py-3 flex items-center gap-2">
                    <div className="h-1.5 w-1.5 rounded-full bg-muted-foreground animate-bounce [animation-delay:-0.3s]" />
                    <div className="h-1.5 w-1.5 rounded-full bg-muted-foreground animate-bounce [animation-delay:-0.15s]" />
                    <div className="h-1.5 w-1.5 rounded-full bg-muted-foreground animate-bounce" />
                  </div>
                </div>
              )
            }

            // assistant message
            if (msg.role === "assistant") {
              return (
                <div key={i} className="flex justify-start">
                  <div className="w-full max-w-[92%]">
                    <RecipeCard
                      recipe={msg.recipe}
                      original={recipe!}
                      isSaving={saveLoading}
                      onSave={handleSave}
                      isLatest={i === latestAssistantIndex}
                    />
                  </div>
                </div>
              )
            }

            return null
          })}

          {error && (
            <div className="flex flex-col items-center gap-2 py-1">
              <p className="text-sm text-destructive text-center">{error}</p>
              {lastPrompt && (
                <button
                  type="button"
                  onClick={() => {
                    setError(null)
                    setMessages((prev) => prev.filter((m) => m.role !== "user" || (m as any).content !== lastPrompt))
                    handleSend(lastPrompt)
                  }}
                  className="text-xs text-primary underline underline-offset-2 hover:opacity-80"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Input bar */}
        <div className="flex-shrink-0 border-t bg-background px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="flex gap-2 items-end">
            <Textarea
              ref={inputRef}
              placeholder={hasMessages ? "Refine further…" : "What would you like to change?"}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault()
                  handleSend()
                }
              }}
              className="min-h-[44px] max-h-[120px] resize-none text-sm flex-1"
              rows={1}
              disabled={loading}
            />
            <Button
              size="sm"
              onClick={() => handleSend()}
              disabled={!input.trim() || loading}
              className="shrink-0 h-11 w-11 p-0 bg-accent text-accent-foreground hover:bg-accent/90"
            >
              {loading ? (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-accent-foreground border-t-transparent" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
