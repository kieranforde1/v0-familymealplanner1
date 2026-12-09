"use client"

// Add a shop's till receipt (for food not bought on Ocado): take or pick a photo or PDF,
// Claude reads it, you check the items, and they go into stock and spending.

import { useRef, useState } from "react"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { toast } from "@/hooks/use-toast"
import { Camera, Loader2, Plus, Receipt, Trash2 } from "lucide-react"
import { formatPence } from "@/lib/ocado/select-product"
import { prepareReceipt } from "@/lib/orders/receipt-image"
import type { ShopReceipt, Storage } from "@/lib/orders/shop-receipt"

interface EditLine {
  id: number
  name: string
  quantity: number
  price: string
  storage: Storage | ""
}

const toPounds = (p: number) => (p / 100).toFixed(2)
const toPence = (s: string) => {
  const n = Number(s.replace(/[£,\s]/g, ""))
  return Number.isFinite(n) ? Math.round(n * 100) : NaN
}

let nextId = 1

export function ShopReceiptButton({ onSaved }: { onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState<"pick" | "reading" | "review" | "saving">("pick")
  const [store, setStore] = useState("")
  const [date, setDate] = useState("")
  const [total, setTotal] = useState("")
  const [savings, setSavings] = useState(0)
  const [lines, setLines] = useState<EditLine[]>([])
  const [warnings, setWarnings] = useState<string[]>([])
  const fileRef = useRef<HTMLInputElement>(null)

  const reset = () => {
    setStep("pick")
    setLines([])
    setWarnings([])
    if (fileRef.current) fileRef.current.value = ""
  }

  const read = async (file: File) => {
    setStep("reading")
    try {
      const parts = await prepareReceipt(file)
      const form = new FormData()
      parts.forEach((p, i) => form.append("file", p, `receipt-${i}.${p.type === "application/pdf" ? "pdf" : "jpg"}`))
      const res = await fetch("/api/receipts/read", { method: "POST", body: form })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error)
      const r: ShopReceipt = d.receipt
      setStore(r.store)
      setDate(r.date)
      setTotal(r.totalPence !== null ? toPounds(r.totalPence) : "")
      setSavings(r.savingsPence)
      setLines(r.lines.map((l) => ({ id: nextId++, name: l.name, quantity: l.quantity, price: toPounds(l.pricePence), storage: l.storage ?? "" })))
      setWarnings(r.warnings.filter((w) => !w.startsWith("The items add up")))
      setStep("review")
    } catch (e: any) {
      toast({ title: "Couldn't read the receipt", description: e?.message, variant: "destructive" })
      reset()
    }
  }

  const update = (id: number, change: Partial<EditLine>) => setLines((ls) => ls.map((l) => (l.id === id ? { ...l, ...change } : l)))

  const itemsPence = lines.reduce((sum, l) => sum + (toPence(l.price) || 0), 0) - savings
  const totalPence = total.trim() ? toPence(total) : null
  const off = totalPence !== null && Number.isFinite(totalPence) ? itemsPence - totalPence : 0
  const badLine = lines.some((l) => !l.name.trim() || !Number.isFinite(toPence(l.price)) || toPence(l.price) < 0)

  const save = async () => {
    setStep("saving")
    try {
      const res = await fetch("/api/receipts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          store,
          date,
          totalPence: totalPence !== null && Number.isFinite(totalPence) ? totalPence : null,
          savingsPence: savings,
          lines: lines.map((l) => ({ name: l.name, quantity: l.quantity, pricePence: toPence(l.price), storage: l.storage || null })),
        }),
      })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error)
      toast({
        title: d.duplicate ? "Already added" : `Added ${lines.length} items from ${store}`,
        description: d.duplicate ? "That receipt was saved before, so nothing changed." : "They're in stock and spending now.",
      })
      setOpen(false)
      reset()
      onSaved()
    } catch (e: any) {
      toast({ title: "Couldn't save", description: e?.message, variant: "destructive" })
      setStep("review")
    }
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)} aria-label="Add a receipt" title="Add a shop receipt">
        <Receipt className="h-4 w-4" />
        <span className="ml-2 hidden sm:inline">Add a receipt</span>
      </Button>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          if (step === "reading" || step === "saving") return
          setOpen(o)
          if (!o) reset()
        }}
      >
        <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add a shop receipt</DialogTitle>
            <DialogDescription>
              For food bought in a shop, not on Ocado. Take a photo of the till receipt (flat, in good light, the whole length) or
              pick a PDF.
            </DialogDescription>
          </DialogHeader>

          <input
            ref={fileRef}
            type="file"
            accept="image/*,application/pdf"
            className="hidden"
            aria-label="Receipt photo or PDF"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) read(f)
            }}
          />

          {step === "pick" && (
            <Button className="w-full h-24" variant="outline" onClick={() => fileRef.current?.click()}>
              <Camera className="h-6 w-6 mr-3" /> Take or choose a photo
            </Button>
          )}

          {step === "reading" && (
            <div className="flex items-center justify-center gap-3 py-10 text-sm text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" /> Reading the receipt…
            </div>
          )}

          {(step === "review" || step === "saving") && (
            <div className="flex flex-col gap-4 text-sm">
              {warnings.length > 0 && (
                <ul className="rounded-md border border-amber-500/50 bg-amber-500/10 p-3 space-y-1">
                  {warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground">Shop</span>
                  <Input value={store} onChange={(e) => setStore(e.target.value)} className="h-8" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground">Date</span>
                  <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-8" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground">Total paid (£)</span>
                  <Input value={total} onChange={(e) => setTotal(e.target.value)} inputMode="decimal" className="h-8" />
                </label>
              </div>

              <div className="flex flex-col gap-2">
                <div className="hidden sm:grid grid-cols-[1fr_3.5rem_5rem_7rem_2rem] gap-2 text-xs text-muted-foreground">
                  <span>Item</span>
                  <span>Qty</span>
                  <span>Price £</span>
                  <span>Kept in</span>
                  <span />
                </div>
                {lines.map((l) => (
                  <div
                    key={l.id}
                    className="grid grid-cols-[3.5rem_5rem_1fr_2rem] sm:grid-cols-[1fr_3.5rem_5rem_7rem_2rem] gap-2 items-center border-b pb-2 sm:border-0 sm:pb-0"
                  >
                    <Input value={l.name} onChange={(e) => update(l.id, { name: e.target.value })} className="h-8 min-w-0 col-span-4 sm:col-span-1" aria-label="Item" />
                    <Input
                      type="number"
                      min={1}
                      value={l.quantity}
                      onChange={(e) => update(l.id, { quantity: Math.max(1, Number(e.target.value) || 1) })}
                      className="h-8"
                      aria-label="Quantity"
                    />
                    <Input
                      value={l.price}
                      onChange={(e) => update(l.id, { price: e.target.value })}
                      inputMode="decimal"
                      className="h-8"
                      aria-label="Price in pounds"
                    />
                    <select
                      value={l.storage}
                      onChange={(e) => update(l.id, { storage: e.target.value as Storage | "" })}
                      className="h-8 min-w-0 rounded-md border bg-background px-2 text-sm"
                      aria-label="Kept in"
                    >
                      <option value="">Not sure</option>
                      <option value="fridge">Fridge</option>
                      <option value="freezer">Freezer</option>
                      <option value="cupboard">Cupboard</option>
                    </select>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8"
                      onClick={() => setLines((ls) => ls.filter((x) => x.id !== l.id))}
                      aria-label={`Remove ${l.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                <div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setLines((ls) => [...ls, { id: nextId++, name: "", quantity: 1, price: "", storage: "" }])}
                  >
                    <Plus className="h-4 w-4 mr-1" /> Add an item
                  </Button>
                </div>
              </div>

              <p className="text-muted-foreground">
                {lines.length} items, {formatPence(Math.max(0, itemsPence))}
                {savings > 0 && ` after ${formatPence(savings)} savings`}
                {Math.abs(off) > 50 && (
                  <span className="text-destructive">
                    {" "}
                    · {formatPence(Math.abs(off))} {off > 0 ? "more" : "less"} than the total
                  </span>
                )}
              </p>
            </div>
          )}

          {(step === "review" || step === "saving") && (
            <DialogFooter className="gap-2">
              <Button variant="ghost" onClick={reset} disabled={step === "saving"}>
                Start again
              </Button>
              <Button onClick={save} disabled={step === "saving" || !lines.length || badLine || !date || !store.trim()}>
                {step === "saving" && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                Save {lines.length} items
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
