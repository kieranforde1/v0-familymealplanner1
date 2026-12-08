"use client"

// Food in the house, built from Ocado order emails, with estimated use-by dates.

import { useCallback, useEffect, useMemo, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { toast } from "@/hooks/use-toast"
import { ChevronDown, Loader2, RefreshCw, Snowflake, Trash2, Check } from "lucide-react"
import { formatPence } from "@/lib/ocado/select-product"
import type { StockItem } from "@/lib/orders/stock"

interface OrderSummary {
  id: string
  delivery_date: string
  slot: string | null
  status: string
  source: string
  total_pence: number | null
  final_total_pence: number | null
  items: number
  returned: number
}

const STORAGE_ORDER = ["fridge", "freezer", "fruit bowl", "cupboard"]
const STORAGE_LABEL: Record<string, string> = {
  fridge: "🧊 Fridge",
  freezer: "❄️ Freezer",
  "fruit bowl": "🍎 Fruit bowl",
  cupboard: "🥫 Cupboard",
}

function todayISO(): string {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

export function daysLeft(useBy: string | null, today = todayISO()): number | null {
  if (!useBy) return null
  return Math.round((Date.parse(`${useBy}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86400000)
}

function useByLabel(item: StockItem): { text: string; tone: "red" | "amber" | "muted" } | null {
  const days = daysLeft(item.use_by)
  if (days === null) return null
  const day = new Date(`${item.use_by}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })
  if (item.frozen) return { text: `frozen, eat by ${day}`, tone: "muted" }
  if (days < 0) return { text: `past use-by (${day})`, tone: "red" }
  if (days === 0) return { text: "use today", tone: "red" }
  if (days === 1) return { text: "use by tomorrow", tone: "amber" }
  if (days <= 3) return { text: `use by ${day}`, tone: "amber" }
  return { text: `use by ${day}`, tone: "muted" }
}

const fmtDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })

export function StockView() {
  const [stock, setStock] = useState<StockItem[]>([])
  const [orders, setOrders] = useState<OrderSummary[]>([])
  const [failed, setFailed] = useState<{ message_id: string; kind: string; sent_at: string; error: string | null }[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const [s, o] = await Promise.all([fetch("/api/ocado/stock"), fetch("/api/ocado/orders")])
      if (s.ok) setStock((await s.json()).data ?? [])
      if (o.ok) {
        const d = await o.json()
        setOrders(d.orders ?? [])
        setFailed(d.failed ?? [])
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const refresh = async () => {
    setRefreshing(true)
    try {
      for (let round = 0; round < 6; round++) {
        const res = await fetch("/api/ocado/orders/refresh", { method: "POST" })
        const d = await res.json()
        if (!res.ok) throw new Error(d.error)
        if (!d.remaining) break
      }
      await load()
    } catch (e: any) {
      toast({ title: "Couldn't refresh", description: e?.message, variant: "destructive" })
    } finally {
      setRefreshing(false)
    }
  }

  const update = async (item: StockItem, change: Partial<Pick<StockItem, "status" | "frozen" | "use_by" | "quantity">>) => {
    const res = await fetch(`/api/ocado/stock/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(change),
    })
    if (!res.ok) {
      toast({ title: "Couldn't update", variant: "destructive" })
      return
    }
    const { data } = await res.json()
    setStock((prev) =>
      data.status === "in_stock"
        ? prev.map((s) => (s.id === item.id ? { ...s, ...data, quantity: Number(data.quantity) } : s))
        : prev.filter((s) => s.id !== item.id),
    )
    if (change.status === "binned") toast({ title: `Binned ${item.product_name}`, description: "Counted towards waste." })
  }

  const useSoon = useMemo(
    () => stock.filter((s) => !s.frozen && s.use_by && (daysLeft(s.use_by) ?? 99) <= 2),
    [stock],
  )
  const byStorage = useMemo(() => {
    const groups = new Map<string, StockItem[]>()
    const soon = new Set(useSoon.map((s) => s.id))
    for (const s of stock) {
      if (soon.has(s.id)) continue
      const key = s.frozen ? "freezer" : s.storage
      groups.set(key, [...(groups.get(key) ?? []), s])
    }
    return STORAGE_ORDER.filter((k) => groups.has(k)).map((k) => [k, groups.get(k)!] as const)
  }, [stock, useSoon])

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="animate-spin text-muted-foreground" />
      </div>
    )
  }

  const lastDelivered = orders.find((o) => o.status === "delivered")
  const nextOrder = orders.filter((o) => o.status === "ordered" && o.delivery_date >= todayISO()).at(-1)

  const row = (item: StockItem) => {
    const label = useByLabel(item)
    return (
      <div key={item.id} className="flex items-start justify-between gap-2 py-2 border-b last:border-0">
        <div className="min-w-0">
          <p className="text-sm leading-snug">
            {item.product_name}
            {item.quantity !== 1 && (
              <span className="text-muted-foreground"> × {Number(item.quantity.toFixed(2))}</span>
            )}
          </p>
          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
            {label && (
              <button
                className={`text-xs ${label.tone === "red" ? "text-destructive font-medium" : label.tone === "amber" ? "text-amber-600 font-medium" : "text-muted-foreground"}`}
                onClick={() => setEditing(editing === item.id ? null : item.id)}
                title="Change the use-by date"
              >
                {label.text}
              </button>
            )}
            {!label && (
              <button className="text-xs text-muted-foreground" onClick={() => setEditing(editing === item.id ? null : item.id)}>
                arrived {fmtDate(item.arrived_on)}
              </button>
            )}
            {editing === item.id && (
              <Input
                type="date"
                className="h-7 w-36 text-xs"
                defaultValue={item.use_by ?? ""}
                onChange={(e) => e.target.value && update(item, { use_by: e.target.value })}
              />
            )}
          </div>
        </div>
        <div className="flex gap-1 shrink-0">
          {!item.frozen && item.storage === "fridge" && (daysLeft(item.use_by) ?? 0) >= 0 && (
            <Button size="icon" variant="ghost" className="h-8 w-8" title="Froze it" onClick={() => update(item, { frozen: true })}>
              <Snowflake className="h-4 w-4" />
            </Button>
          )}
          <Button size="icon" variant="ghost" className="h-8 w-8" title="Used it up" onClick={() => update(item, { status: "used" })}>
            <Check className="h-4 w-4" />
          </Button>
          <Button size="icon" variant="ghost" className="h-8 w-8" title="Binned it" onClick={() => update(item, { status: "binned" })}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6 max-w-3xl mx-auto">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-serif font-semibold">What&apos;s in stock</h2>
          <p className="text-sm text-muted-foreground mt-1">
            From your Ocado orders. Use-by dates are estimates: tap one to change it.
            {lastDelivered && ` Last delivery ${fmtDate(lastDelivered.delivery_date)}.`}
            {nextOrder && ` Next: ${fmtDate(nextOrder.delivery_date)}.`}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={refresh} disabled={refreshing}>
          {refreshing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          <span className="ml-2 hidden sm:inline">Refresh</span>
        </Button>
      </div>

      {orders.length === 0 && (
        <Card>
          <CardContent className="py-6 text-sm text-muted-foreground">
            No Ocado orders yet. Set up the Gmail script in <code>integrations/gmail-ocado/README.md</code> to read your order
            emails, then press Refresh.
          </CardContent>
        </Card>
      )}

      {useSoon.length > 0 && (
        <Card className="border-amber-500/50">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Use soon</CardTitle>
          </CardHeader>
          <CardContent>{useSoon.map(row)}</CardContent>
        </Card>
      )}

      {byStorage.map(([storage, items]) => (
        <Card key={storage}>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              {STORAGE_LABEL[storage] ?? storage}
              <Badge variant="secondary">{items.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>{items.map(row)}</CardContent>
        </Card>
      ))}

      {orders.length > 0 && (
        <Collapsible>
          <CollapsibleTrigger className="flex items-center gap-2 text-sm font-medium">
            <ChevronDown className="h-4 w-4" /> Orders
            {failed.length > 0 && <Badge variant="destructive">{failed.length} unread</Badge>}
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-3 flex flex-col gap-1 text-sm">
            {orders.map((o) => (
              <div key={o.id} className="flex justify-between gap-2 py-1 border-b">
                <span>
                  {fmtDate(o.delivery_date)} · {o.items} items
                  {o.returned > 0 && <span className="text-muted-foreground"> · {o.returned} returned</span>}
                  {o.status !== "delivered" && <span className="text-muted-foreground"> · {o.status}</span>}
                </span>
                <span>{formatPence(o.final_total_pence ?? o.total_pence ?? 0)}</span>
              </div>
            ))}
            {failed.map((f) => (
              <p key={f.message_id} className="text-xs text-destructive">
                Couldn&apos;t read a {f.kind} email from {new Date(f.sent_at).toLocaleDateString("en-GB")}: {f.error}
              </p>
            ))}
          </CollapsibleContent>
        </Collapsible>
      )}
    </div>
  )
}
