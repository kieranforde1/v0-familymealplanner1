// Reads the pack size Ocado shows under a product ("500ml", "4 x 400g",
// "6 per pack", "Typically 150g", "Each") into a quantity.

import type { BaseUnit } from "../utils/quantity"

export interface PackSize {
  qty: number
  unit: BaseUnit
}

const UNIT_FACTORS: Array<[RegExp, BaseUnit, number]> = [
  [/^(kg|kilo|kilos)$/i, "g", 1000],
  [/^(g|gr|grams?)$/i, "g", 1],
  [/^(l|ltr|litres?|liters?)$/i, "ml", 1000],
  [/^(cl)$/i, "ml", 10],
  [/^(ml)$/i, "ml", 1],
]

function sized(qty: number, unitText: string): PackSize | null {
  for (const [re, unit, factor] of UNIT_FACTORS) {
    if (re.test(unitText)) return { qty: qty * factor, unit }
  }
  return null
}

export function parsePackSize(text: string | null | undefined): PackSize | null {
  if (!text) return null
  const t = text
    .toLowerCase()
    .replace(/typically:?|approx\.?|min\.?|minimum|serves \d+|per pack|pack of/g, (m) => (m.startsWith("per") || m.startsWith("pack") ? " pack " : " "))
    .replace(/\s+/g, " ")
    .trim()

  // "4 x 400g", "6x25g"
  const multi = t.match(/(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)\s*([a-z]+)/)
  if (multi) {
    const inner = sized(parseFloat(multi[2]), multi[3])
    if (inner) return { qty: inner.qty * parseFloat(multi[1]), unit: inner.unit }
  }

  // "500ml", "1.5 kg", "400 g"
  const single = t.match(/(\d+(?:\.\d+)?)\s*([a-z]+)/)
  if (single) {
    const s = sized(parseFloat(single[1]), single[2])
    if (s) return s
  }

  // "6 pack", "pack 6", "x6", "6 each", "12 eggs"
  const count = t.match(/(?:x\s*)?(\d+)\s*(?:pack|each|per|pcs|pieces)?/) ?? t.match(/pack\s*(\d+)/)
  if (count) return { qty: parseInt(count[1], 10), unit: "each" }

  if (/\beach\b|\bsingle\b|\bloose\b/.test(t)) return { qty: 1, unit: "each" }
  return null
}

export function formatPackSize(p: PackSize): string {
  if (p.unit === "g") return p.qty >= 1000 ? `${p.qty / 1000}kg` : `${p.qty}g`
  if (p.unit === "ml") return p.qty >= 1000 ? `${p.qty / 1000}L` : `${p.qty}ml`
  return p.qty === 1 ? "each" : `${p.qty} pack`
}
