// A till receipt from a shop (Tesco, Aldi, the corner shop...), read from a photo or PDF.
// Claude reads it (read-shop-receipt.ts); this file checks and tidies what it read so the
// review screen and the save step can trust it. Pure, so it's tested.

export type Storage = "fridge" | "cupboard" | "freezer"

export interface ShopReceiptLine {
  name: string
  quantity: number
  /** What was paid for the line, after any discount on that line */
  pricePence: number
  storage: Storage | null
}

export interface ShopReceipt {
  store: string
  /** YYYY-MM-DD */
  date: string
  /** What was paid in the end, if the receipt says */
  totalPence: number | null
  /** Multibuy and loyalty savings not already taken off the lines */
  savingsPence: number
  lines: ShopReceiptLine[]
  /** Things the person should look at before saving */
  warnings: string[]
}

const STORAGE = new Set(["fridge", "cupboard", "freezer"])
const ISO = /^\d{4}-\d{2}-\d{2}$/

const int = (v: unknown): number | null => {
  const n = typeof v === "string" ? Number(v) : v
  return typeof n === "number" && Number.isFinite(n) ? Math.round(n) : null
}

/** Sum of the lines less the savings: what the receipt should total */
export function receiptSum(r: Pick<ShopReceipt, "lines" | "savingsPence">): number {
  return r.lines.reduce((sum, l) => sum + l.pricePence, 0) - r.savingsPence
}

/**
 * Turns whatever came back into a receipt we can save. Drops lines with no name, merges
 * repeated lines for the same product (tills often print each scan separately), and
 * says when the lines don't add up to the total.
 */
export function cleanShopReceipt(raw: any, today: string): ShopReceipt {
  const warnings: string[] = []
  const store = typeof raw?.store === "string" && raw.store.trim() ? raw.store.trim().slice(0, 60) : "Shop"
  if (store === "Shop") warnings.push("Couldn't see which shop this was from.")

  let date = typeof raw?.date === "string" && ISO.test(raw.date) ? raw.date : null
  if (!date || date > today) {
    if (date) warnings.push("The date on the receipt is in the future, so today's date is used.")
    else warnings.push("Couldn't read the date, so today's date is used.")
    date = today
  }

  const byName = new Map<string, ShopReceiptLine>()
  for (const l of Array.isArray(raw?.lines) ? raw.lines : []) {
    const name = typeof l?.name === "string" ? l.name.replace(/\s+/g, " ").trim().slice(0, 120) : ""
    const price = int(l?.price_pence)
    if (!name || price === null) continue
    const quantity = Math.max(1, int(l?.quantity) ?? 1)
    const storage = STORAGE.has(l?.storage) ? (l.storage as Storage) : null
    const key = name.toLowerCase()
    const prev = byName.get(key)
    if (prev) {
      prev.quantity += quantity
      prev.pricePence += price
    } else {
      byName.set(key, { name, quantity, pricePence: price, storage })
    }
  }
  // A line that ends up costing nothing or less (a refunded item) isn't stock
  const lines = Array.from(byName.values()).filter((l) => l.pricePence >= 0)
  if (lines.length === 0) warnings.push("No items found. Try a clearer photo, flat and in good light.")

  const savingsPence = Math.max(0, int(raw?.savings_pence) ?? 0)
  const totalPence = int(raw?.total_pence)
  const receipt: ShopReceipt = { store, date, totalPence: totalPence && totalPence > 0 ? totalPence : null, savingsPence, lines, warnings }

  if (receipt.totalPence !== null && lines.length) {
    const diff = receiptSum(receipt) - receipt.totalPence
    // Bag charges and rounding are a few pence; more than that means a line was misread or missed
    if (Math.abs(diff) > 50) {
      warnings.push(
        `The items add up to ${diff > 0 ? "more" : "less"} than the receipt's total (by £${(Math.abs(diff) / 100).toFixed(2)}). Check the prices.`,
      )
    }
  }
  return receipt
}

/** Checks a receipt sent back from the review screen before it's saved */
export function validateShopReceipt(body: any, today: string): { receipt: ShopReceipt } | { error: string } {
  if (!body || typeof body !== "object") return { error: "No receipt" }
  if (typeof body.date !== "string" || !ISO.test(body.date) || body.date > today) return { error: "Pick the date of the shop" }
  const receipt = cleanShopReceipt(
    {
      store: body.store,
      date: body.date,
      total_pence: body.totalPence,
      savings_pence: body.savingsPence,
      lines: (Array.isArray(body.lines) ? body.lines : []).map((l: any) => ({
        name: l?.name,
        quantity: l?.quantity,
        price_pence: l?.pricePence,
        storage: l?.storage,
      })),
    },
    today,
  )
  if (receipt.lines.length === 0) return { error: "Add at least one item" }
  if (receipt.lines.length > 300) return { error: "That's too many items for one receipt" }
  return { receipt }
}
