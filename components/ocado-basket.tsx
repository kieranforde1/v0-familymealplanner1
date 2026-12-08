"use client"

// Review screen for the Ocado basket: shows what will be bought for each
// ingredient and why, lets you add Ocado products, prefer or block them, and
// copies the final list for adding to the Ocado basket.

import type React from "react"
import { useCallback, useEffect, useMemo, useState } from "react"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { toast } from "@/hooks/use-toast"
import { ChevronDown, ExternalLink, Loader2, RefreshCw } from "lucide-react"
import { optionAsChoice, planAsText, planTotal, type PlanItem, type PlanOption } from "@/lib/ocado/plan"

interface Regular {
  name: string
  share: number
  quantity: number
  pence: number
  ingredientKey: string | null
  included: boolean
}
import { DEFAULT_SETTINGS, formatPence, type SelectionSettings, type ShelfLife } from "@/lib/ocado/select-product"

interface BasketRun {
  id: string
  items: PlanItem[]
  total_pence: number
  status: "draft" | "approved" | "pushed" | "bought"
}

interface HistoryRow {
  id: string
  date: string
  totalPence: number
  status: "pushed" | "bought"
  listName: string | null
}

interface OcadoBasketProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  shoppingListId: string | null
  shoppingListName?: string
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body?.error ?? `Request failed (${res.status})`)
  return body.data as T
}

const SHELF_LIFE_LABELS: Record<ShelfLife, string> = {
  "long-life": "Cupboard & freezer",
  chilled: "Meat, dairy & bread",
  fresh: "Fruit & veg",
}

export function OcadoBasket({ open, onOpenChange, shoppingListId, shoppingListName }: OcadoBasketProps) {
  const [run, setRun] = useState<BasketRun | null>(null)
  const [busy, setBusy] = useState(false)
  const [settings, setSettings] = useState<SelectionSettings>(DEFAULT_SETTINGS)
  const [pasteText, setPasteText] = useState("")
  const [checkMatches, setCheckMatches] = useState(true)
  const [history, setHistory] = useState<HistoryRow[]>([])

  const build = useCallback(
    async (runId?: string) => {
      setBusy(true)
      try {
        const data = await api<BasketRun>("/api/ocado/plan", {
          method: "POST",
          body: JSON.stringify({ listId: shoppingListId, runId }),
        })
        setRun(data)
      } catch (error) {
        toast({ title: "Couldn't work out the basket", description: String((error as Error).message), variant: "destructive" })
      } finally {
        setBusy(false)
      }
    },
    [shoppingListId],
  )

  useEffect(() => {
    if (!open) return
    build()
    api<SelectionSettings>("/api/ocado/settings").then(setSettings).catch(() => {})
    api<HistoryRow[]>("/api/ocado/history").then(setHistory).catch(() => {})
    // Only when the sheet opens or the list changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, shoppingListId])

  const saveItems = async (items: PlanItem[]) => {
    if (!run) return
    setRun({ ...run, items, total_pence: planTotal(items) })
    try {
      await api(`/api/ocado/plan/${run.id}`, { method: "PATCH", body: JSON.stringify({ items }) })
    } catch (error) {
      toast({ title: "Couldn't save the change", description: String((error as Error).message), variant: "destructive" })
    }
  }

  const updateItem = (key: string, change: (item: PlanItem) => PlanItem) => {
    if (!run) return
    saveItems(run.items.map((i) => (i.ingredientKey === key ? change(i) : i)))
  }

  const setLinkStatus = async (option: PlanOption, status: PlanOption["status"]) => {
    try {
      await api(`/api/ocado/links/${option.linkId}`, { method: "PATCH", body: JSON.stringify({ status }) })
      await build(run?.id)
    } catch (error) {
      toast({ title: "Couldn't update the product", description: String((error as Error).message), variant: "destructive" })
    }
  }

  const removeLink = async (option: PlanOption) => {
    try {
      await api(`/api/ocado/links/${option.linkId}`, { method: "DELETE" })
      await build(run?.id)
    } catch (error) {
      toast({ title: "Couldn't remove the product", description: String((error as Error).message), variant: "destructive" })
    }
  }

  const addProducts = async (ingredientKey: string, products: unknown[], check = false) => {
    const result = await api<{ saved: number; problems: string[]; removed: string[]; checked: boolean }>(
      "/api/ocado/products",
      { method: "POST", body: JSON.stringify({ ingredientKey, products, check }) },
    )
    if (result.problems.length) {
      toast({ title: `Skipped ${result.problems.length} product(s)`, description: result.problems.join("\n"), variant: "destructive" })
    }
    if (result.removed.length) {
      toast({ title: `Left out ${result.removed.length} that aren't ${ingredientKey}`, description: result.removed.join(", ") })
    }
    if (check && !result.checked) {
      toast({ title: "Couldn't check matches with Claude", description: "All products were saved; review them." })
    }
    return result.saved
  }

  const importPasted = async () => {
    let parsed: unknown
    try {
      parsed = JSON.parse(pasteText)
    } catch {
      toast({ title: "That isn't valid JSON", variant: "destructive" })
      return
    }
    if (!Array.isArray(parsed)) {
      toast({ title: "Paste a JSON list of products", variant: "destructive" })
      return
    }
    const byIngredient = new Map<string, unknown[]>()
    for (const p of parsed as Array<Record<string, unknown>>) {
      const key = typeof p?.ingredient === "string" ? p.ingredient.toLowerCase().trim() : ""
      if (!key) continue
      byIngredient.set(key, [...(byIngredient.get(key) ?? []), p])
    }
    setBusy(true)
    try {
      let saved = 0
      for (const [key, products] of byIngredient) saved += await addProducts(key, products, checkMatches)
      toast({ title: `Saved ${saved} product(s)` })
      setPasteText("")
      await build(run?.id)
    } catch (error) {
      toast({ title: "Couldn't save products", description: String((error as Error).message), variant: "destructive" })
    } finally {
      setBusy(false)
    }
  }

  const saveSettings = async () => {
    try {
      await api("/api/ocado/settings", { method: "PUT", body: JSON.stringify(settings) })
      await build(run?.id)
      toast({ title: "Rules saved" })
    } catch (error) {
      toast({ title: "Couldn't save the rules", description: String((error as Error).message), variant: "destructive" })
    }
  }

  const markBought = async () => {
    if (!run) return
    setBusy(true)
    try {
      const result = await api<{ pantryUpdates: string[] }>(`/api/ocado/plan/${run.id}/bought`, { method: "POST" })
      setRun({ ...run, status: "bought" })
      toast({
        title: "Marked as bought",
        description: result.pantryUpdates.length ? `Pantry: ${result.pantryUpdates.join(", ")}` : "No pantry changes.",
      })
      api<HistoryRow[]>("/api/ocado/history").then(setHistory).catch(() => {})
    } catch (error) {
      toast({ title: "Couldn't mark as bought", description: String((error as Error).message), variant: "destructive" })
    } finally {
      setBusy(false)
    }
  }

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast({ title: `${what} copied` })
    } catch {
      toast({ title: "Couldn't copy to the clipboard", variant: "destructive" })
    }
  }

  const items = run?.items ?? []
  const toBuy = items.filter((i) => !i.skip)
  const missing = toBuy.filter((i) => !i.choice)

  // Regulars from past orders; ones already covered by a recipe ingredient are left out
  const [regulars, setRegulars] = useState<Regular[]>([])
  useEffect(() => {
    if (!open) return
    fetch("/api/ocado/regulars")
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((d) => setRegulars(d.data ?? []))
      .catch(() => {})
  }, [open])
  const planKeys = useMemo(() => new Set(items.map((i) => i.ingredientKey)), [items])
  const shownRegulars = regulars.filter((r) => !r.ingredientKey || !planKeys.has(r.ingredientKey))
  const includedRegulars = shownRegulars.filter((r) => r.included)
  const regularsPence = includedRegulars.reduce((s, r) => s + r.pence, 0)
  const toggleRegular = async (name: string) => {
    const next = regulars.map((r) => (r.name === name ? { ...r, included: !r.included } : r))
    setRegulars(next)
    await fetch("/api/ocado/regulars", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ skipped: next.filter((r) => !r.included).map((r) => r.name) }),
    }).catch(() => {})
  }

  const total = useMemo(() => planTotal(items) + regularsPence, [items, regularsPence])

  const searchTask = useMemo(() => {
    const list = missing.map((i) => `- ${i.ingredientKey}: search for "${i.name}" (need ${i.amount || "some"})`).join("\n")
    return `On ocado.com, search for each ingredient below. For each, note up to 5 suitable products (the ingredient itself, not something that contains it), across different pack sizes.

${list}

Reply with only a JSON list in this format, one entry per product, with "ingredient" copied exactly from the start of the line (before the colon):
[{"ingredient": "olive oil", "name": "Ocado Olive Oil 500ml", "pack_size": "500ml", "price": 4.50, "url": "https://www.ocado.com/products/...", "multibuy_count": null, "multibuy_price_pence": null}]

pack_size is what Ocado shows under the name (e.g. "4 x 400g", "6 per pack", "Typically 150g"). price is in pounds. Only fill in multibuy fields for offers like "3 for £5" (count 3, price 500).`
  }, [missing])

  const basketTask = useMemo(
    () =>
      `On ocado.com, add these to my basket (I'm logged in). Add exactly the quantity shown; don't remove anything already in the basket. If one is out of stock, skip it and tell me which.

${planAsText(items)}${
        includedRegulars.length
          ? `\n\nAlso add these regulars:\n${includedRegulars.map((r) => `- ${r.quantity} × ${r.name}`).join("\n")}`
          : ""
      }`,
    [items, includedRegulars],
  )

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-3xl overflow-y-auto p-4">
        <SheetHeader className="p-0">
          <SheetTitle>Ocado basket{shoppingListName ? ` — ${shoppingListName}` : ""}</SheetTitle>
          <SheetDescription>
            Picks the best value per gram or millilitre, as long as it doesn&apos;t cost much more than the cheapest way to get
            enough.
          </SheetDescription>
        </SheetHeader>

        <div className="flex flex-wrap items-center gap-2 my-4">
          <Button size="sm" variant="outline" onClick={() => build(run?.id)} disabled={busy}>
            {busy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-1 h-4 w-4" />}
            Recalculate
          </Button>
          <Button size="sm" onClick={() => copy(basketTask, "Basket list")} disabled={toBuy.every((i) => !i.choice)}>
            Copy basket list
          </Button>
          {missing.length > 0 && (
            <Button size="sm" variant="secondary" onClick={() => copy(searchTask, "Product search task")}>
              Copy product search ({missing.length})
            </Button>
          )}
          {run && run.status !== "bought" && toBuy.some((i) => i.choice) && (
            <Button size="sm" variant="outline" onClick={markBought} disabled={busy} title="Adds leftovers of things that keep to the pantry">
              Mark as bought
            </Button>
          )}
          {run?.status === "bought" && <Badge variant="secondary">Bought</Badge>}
          <div className="ml-auto text-sm">
            <span className="text-muted-foreground">Total </span>
            <span className="font-semibold">{formatPence(total)}</span>
            {missing.length > 0 && <span className="text-muted-foreground"> · {missing.length} without a product</span>}
          </div>
        </div>

        <Collapsible className="mb-2">
          <CollapsibleTrigger className="flex items-center gap-1 text-sm font-medium">
            <ChevronDown className="h-4 w-4" /> Add products from Ocado
          </CollapsibleTrigger>
          <CollapsibleContent className="space-y-2 pt-2">
            <p className="text-xs text-muted-foreground">
              Use <strong>Copy product search</strong>, give it to Claude in Chrome (or fill it in yourself), then paste the JSON
              list it returns here. The Ocado browser extension does this step automatically once it&apos;s set up.
            </p>
            <Textarea
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder='[{"ingredient": "olive oil", "name": "…", "pack_size": "500ml", "price": 4.5, "url": "…"}]'
              rows={4}
              className="font-mono text-xs"
            />
            <div className="flex items-center gap-3">
              <Button size="sm" onClick={importPasted} disabled={!pasteText.trim() || busy}>
                Save products
              </Button>
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Checkbox checked={checkMatches} onCheckedChange={(v) => setCheckMatches(v === true)} />
                Ask Claude to leave out products that aren&apos;t the ingredient
              </label>
            </div>
          </CollapsibleContent>
        </Collapsible>

        <Collapsible className="mb-4">
          <CollapsibleTrigger className="flex items-center gap-1 text-sm font-medium">
            <ChevronDown className="h-4 w-4" /> Value rules
          </CollapsibleTrigger>
          <CollapsibleContent className="space-y-3 pt-2">
            <p className="text-xs text-muted-foreground">
              A product can be picked if it costs no more than the cheapest option plus the larger of the two allowances. For
              food that doesn&apos;t keep, it also can&apos;t buy more than the set multiple of what&apos;s needed. &quot;wks&quot;
              lets a bigger pack win for things you use regularly: up to that many weeks of your usual use, based on your
              last 12 weeks of plans.
            </p>
            {(Object.keys(SHELF_LIFE_LABELS) as ShelfLife[]).map((life) => {
              const rule = settings.rules[life]
              const set = (change: Partial<typeof rule>) =>
                setSettings({ ...settings, rules: { ...settings.rules, [life]: { ...rule, ...change } } })
              return (
                <div key={life} className="grid grid-cols-5 gap-2 items-center text-sm">
                  <span>{SHELF_LIFE_LABELS[life]}</span>
                  <label className="flex items-center gap-1">
                    £
                    <Input
                      type="number"
                      step="0.05"
                      min="0"
                      value={rule.headroomPence / 100}
                      onChange={(e) => set({ headroomPence: Math.round(Number(e.target.value) * 100) })}
                      className="h-8"
                    />
                  </label>
                  <label className="flex items-center gap-1">
                    <Input
                      type="number"
                      step="5"
                      min="0"
                      value={Math.round(rule.headroomPercent * 100)}
                      onChange={(e) => set({ headroomPercent: Number(e.target.value) / 100 })}
                      className="h-8"
                    />
                    %
                  </label>
                  <label className="flex items-center gap-1">
                    max
                    <Input
                      type="number"
                      step="0.5"
                      min="1"
                      placeholder="no cap"
                      value={rule.overbuyFactor ?? ""}
                      onChange={(e) => set({ overbuyFactor: e.target.value ? Number(e.target.value) : null })}
                      className="h-8"
                    />
                    ×
                  </label>
                  <label className="flex items-center gap-1" title="Weeks of your usual use a bigger pack may cover">
                    <Input
                      type="number"
                      step="1"
                      min="0"
                      value={rule.futureWeeks ?? 0}
                      onChange={(e) => set({ futureWeeks: Number(e.target.value) || 0 })}
                      className="h-8"
                    />
                    wks
                  </label>
                </div>
              )
            })}
            <Button size="sm" variant="outline" onClick={saveSettings}>
              Save rules
            </Button>
          </CollapsibleContent>
        </Collapsible>

        {shownRegulars.length > 0 && (
          <Collapsible className="mb-4">
            <CollapsibleTrigger className="flex items-center gap-1 text-sm font-medium">
              <ChevronDown className="h-4 w-4" /> Regulars ({includedRegulars.length} of {shownRegulars.length},{" "}
              {formatPence(regularsPence)})
            </CollapsibleTrigger>
            <CollapsibleContent className="pt-2 text-sm">
              <p className="text-xs text-muted-foreground mb-2">
                Things in at least half of your last 8 Ocado orders. Ticked ones go in the basket list and the total.
              </p>
              <ul className="space-y-1">
                {shownRegulars.map((r) => (
                  <li key={r.name} className="flex items-center gap-2">
                    <Checkbox checked={r.included} onCheckedChange={() => toggleRegular(r.name)} id={`reg-${r.name}`} />
                    <label htmlFor={`reg-${r.name}`} className="flex-1 min-w-0 truncate">
                      {r.quantity} × {r.name}
                    </label>
                    <span className="text-xs text-muted-foreground whitespace-nowrap">
                      {Math.round(r.share * 100)}% of orders · {formatPence(r.pence)}
                    </span>
                  </li>
                ))}
              </ul>
            </CollapsibleContent>
          </Collapsible>
        )}

        {history.length > 0 && (
          <Collapsible className="mb-4">
            <CollapsibleTrigger className="flex items-center gap-1 text-sm font-medium">
              <ChevronDown className="h-4 w-4" /> Spend history
            </CollapsibleTrigger>
            <CollapsibleContent className="pt-2 text-sm">
              {(() => {
                const recent = history.slice(0, 4)
                const avg = recent.reduce((s, h) => s + h.totalPence, 0) / recent.length
                return (
                  <p className="text-xs text-muted-foreground mb-2">
                    Average of the last {recent.length}: {formatPence(avg)}
                  </p>
                )
              })()}
              <ul className="space-y-1">
                {history.map((h) => (
                  <li key={h.id} className="flex justify-between gap-2">
                    <span>
                      {new Date(h.date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                      {h.listName ? ` · ${h.listName}` : ""}
                      {h.status === "pushed" ? <span className="text-muted-foreground"> (in basket)</span> : null}
                    </span>
                    <span className="font-medium">{formatPence(h.totalPence)}</span>
                  </li>
                ))}
              </ul>
            </CollapsibleContent>
          </Collapsible>
        )}

        {!run && busy && (
          <div className="flex justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        )}
        {run && items.length === 0 && (
          <p className="text-sm text-muted-foreground py-6 text-center">No ingredients in this shopping list.</p>
        )}

        <div className="space-y-2">
          {items.map((item) => (
            <BasketRow
              key={item.ingredientKey}
              item={item}
              onToggle={() => updateItem(item.ingredientKey, (i) => ({ ...i, skip: !i.skip }))}
              onPick={(o) =>
                updateItem(item.ingredientKey, (i) => ({ ...i, manual: true, reason: "Picked by hand.", choice: optionAsChoice(o) }))
              }
              onStatus={setLinkStatus}
              onRemove={removeLink}
              onAdd={async (product) => {
                try {
                  if (await addProducts(item.ingredientKey, [product])) await build(run?.id)
                } catch (error) {
                  toast({ title: "Couldn't add the product", description: String((error as Error).message), variant: "destructive" })
                }
              }}
            />
          ))}
        </div>
      </SheetContent>
    </Sheet>
  )
}

interface BasketRowProps {
  item: PlanItem
  onToggle: () => void
  onPick: (o: PlanOption) => void
  onStatus: (o: PlanOption, status: PlanOption["status"]) => void
  onRemove: (o: PlanOption) => void
  onAdd: (product: { name: string; pack_size: string; price: number; url?: string }) => Promise<void>
}

function BasketRow({ item, onToggle, onPick, onStatus, onRemove, onAdd }: BasketRowProps) {
  const [name, setName] = useState("")
  const [packSize, setPackSize] = useState("")
  const [price, setPrice] = useState("")
  const [url, setUrl] = useState("")

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !price) return
    await onAdd({ name: name.trim(), pack_size: packSize.trim(), price: Number(price), url: url.trim() || undefined })
    setName("")
    setPackSize("")
    setPrice("")
    setUrl("")
  }

  return (
    <div className={`rounded-lg border p-3 ${item.skip ? "opacity-60" : ""}`}>
      <div className="flex items-start gap-3">
        <Checkbox checked={!item.skip} onCheckedChange={onToggle} className="mt-1" aria-label={`Buy ${item.name}`} />
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-medium">{item.name}</span>
            <span className="text-xs text-muted-foreground">{item.amount || "no amount"}</span>
            {item.inPantry && (
              <Badge variant="secondary" className="text-xs">
                In pantry
              </Badge>
            )}
          </div>
          {item.choice ? (
            <div className="text-sm mt-1">
              <span className="font-medium">
                {item.choice.packs} × {item.choice.name}
              </span>
              {item.choice.url && (
                <a href={item.choice.url} target="_blank" rel="noreferrer" className="inline-flex ml-1 align-middle">
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
              <span className="text-muted-foreground">
                {" "}
                · {formatPence(item.choice.costPence)} · {item.choice.unitPrice}
              </span>
              <p className="text-xs text-muted-foreground mt-0.5">{item.reason}</p>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground mt-1">{item.reason}</p>
          )}
        </div>
      </div>

      <Collapsible className="mt-2 pl-7">
        <CollapsibleTrigger className="flex items-center gap-1 text-xs text-muted-foreground">
          <ChevronDown className="h-3 w-3" /> {item.options.length} product{item.options.length === 1 ? "" : "s"} · add more
        </CollapsibleTrigger>
        <CollapsibleContent className="space-y-1 pt-2">
          {item.options.map((o) => (
            <div key={o.productId} className="flex flex-wrap items-center gap-2 text-xs">
              <span className={`flex-1 min-w-[12rem] ${o.eligible ? "" : "text-muted-foreground"}`}>
                {o.status === "preferred" && "★ "}
                {o.name}
                {o.packs > 0 && ` · ${o.packs} × = ${formatPence(o.costPence)} · ${o.unitPrice}`}
                {o.excludedBecause && <span className="block text-muted-foreground">{o.excludedBecause}</span>}
              </span>
              {o.packs > 0 && item.choice?.productId !== o.productId && (
                <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => onPick(o)}>
                  Use
                </Button>
              )}
              {o.status !== "preferred" && o.status !== "blocked" && (
                <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => onStatus(o, "preferred")}>
                  Always
                </Button>
              )}
              {o.status === "preferred" && (
                <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => onStatus(o, "allowed")}>
                  Unprefer
                </Button>
              )}
              {o.status === "blocked" ? (
                <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => onStatus(o, "allowed")}>
                  Unblock
                </Button>
              ) : (
                <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => onStatus(o, "blocked")}>
                  Never
                </Button>
              )}
              <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => onRemove(o)}>
                Remove
              </Button>
            </div>
          ))}
          <form onSubmit={submit} className="grid grid-cols-2 sm:grid-cols-5 gap-1 pt-1">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Product name" className="h-7 text-xs sm:col-span-2" />
            <Input value={packSize} onChange={(e) => setPackSize(e.target.value)} placeholder="Pack, e.g. 4 x 400g" className="h-7 text-xs" />
            <Input
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="Price £"
              type="number"
              step="0.01"
              min="0"
              className="h-7 text-xs"
            />
            <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Ocado link (optional)" className="h-7 text-xs" />
            <Button type="submit" size="sm" variant="outline" className="h-7 text-xs col-span-2 sm:col-span-5" disabled={!name.trim() || !price}>
              Add product
            </Button>
          </form>
        </CollapsibleContent>
      </Collapsible>
    </div>
  )
}

export default OcadoBasket
