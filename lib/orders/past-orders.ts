// Past orders copied from the Ocado account's order history (e.g. by Claude in Chrome)
// and pasted in as JSON. Reading the paste is pure; saving it is in db.ts.

import { parseDate } from "./parse-email"

export interface PastOrderLine {
  name: string
  quantity: number
  pricePence: number
}

export interface PastOrder {
  deliveryDate: string
  orderNo: string | null
  status: "delivered" | "cancelled"
  totalPence: number | null
  lines: PastOrderLine[]
}

export interface ReadPastOrders {
  orders: PastOrder[]
  skipped: string[]
}

function toPence(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return Math.round(v * 100)
  if (typeof v === "string") {
    const m = v.replace(/,/g, "").match(/-?\d+(\.\d+)?/)
    if (!m) return null
    // "95p"
    if (/^\s*\d+\s*p\s*$/i.test(v)) return parseInt(m[0], 10)
    return Math.round(parseFloat(m[0]) * 100)
  }
  return null
}

function toDate(v: unknown): string | null {
  if (typeof v !== "string") return null
  const iso = v.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  const uk = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (uk) return `${uk[3]}-${uk[2].padStart(2, "0")}-${uk[1].padStart(2, "0")}`
  return parseDate(v)
}

function str(v: unknown): string | null {
  if (typeof v === "number") return String(v)
  return typeof v === "string" && v.trim() ? v.trim() : null
}

/** Reads pasted JSON: an array of orders, or { orders: [...] }. Accepts £ strings or numbers in pounds. */
export function readPastOrders(text: string): ReadPastOrders {
  let data: unknown
  try {
    // Claude sometimes wraps JSON in a code fence
    data = JSON.parse(text.replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```\s*$/, ""))
  } catch {
    throw new Error("That isn't valid JSON. Paste exactly what Claude gave you.")
  }
  const list = Array.isArray(data) ? data : (data as any)?.orders
  if (!Array.isArray(list)) throw new Error('Expected a list of orders, or { "orders": [...] }')

  const orders: PastOrder[] = []
  const skipped: string[] = []
  list.forEach((o: any, i: number) => {
    const deliveryDate = toDate(o?.delivery_date ?? o?.date)
    if (!deliveryDate) {
      skipped.push(`Order ${i + 1}: no delivery date`)
      return
    }
    const cancelled = /cancel/i.test(String(o?.status ?? ""))
    const lines: PastOrderLine[] = []
    for (const item of Array.isArray(o?.items) ? o.items : []) {
      const name = str(item?.name)
      const quantity = Math.round(Number(item?.quantity ?? 1))
      if (!name || !(quantity > 0)) continue
      lines.push({ name, quantity, pricePence: toPence(item?.price) ?? 0 })
    }
    if (!cancelled && lines.length === 0) {
      skipped.push(`${deliveryDate}: no items`)
      return
    }
    orders.push({
      deliveryDate,
      orderNo: str(o?.order_no ?? o?.order_number),
      status: cancelled ? "cancelled" : "delivered",
      totalPence: toPence(o?.total),
      lines,
    })
  })
  return { orders, skipped }
}

/** Instructions for Claude in Chrome, to copy and paste. */
export const PAST_ORDERS_PROMPT = `I'm logged in to Ocado in this tab. Please collect my past orders.

1. Go to my account's past orders (Ocado's "My orders" / order history page).
2. Open each delivered or cancelled order, newest first, going back up to 12 months.
3. For each order, note: delivery date, order number, status (delivered or cancelled), total charged, and every item with the quantity delivered and the price paid for that line (after offers). Leave out items marked unavailable or not delivered.
4. Don't change anything in my account or basket, and don't open payment or address settings.

Reply with only JSON in this shape, in batches of about 10 orders per message so nothing gets cut off:

{"orders":[{"delivery_date":"2026-09-24","order_no":"1234567890","status":"delivered","total":"£98.12","items":[{"name":"Ocado Semi Skimmed Milk 2.27L","quantity":2,"price":"£3.30"}]}]}`
