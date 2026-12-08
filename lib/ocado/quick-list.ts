// Two things that start from pasted text:
//  - a shopping note ("milk, bread x2, something for packed lunches") → products to buy, best value first
//  - the Ocado basket page → items that could be bought more cheaply
// Claude reads the text and matches it to products the app knows; the value rule picks.

import { getAnthropicClient } from "@/lib/anthropic/client"
import type { BaseUnit, Quantity } from "@/lib/utils/quantity"
import { catalogueCandidate, catalogueForPrompt, type CatalogueProduct } from "./catalogue"
import {
  DEFAULT_SETTINGS,
  displayUnitPrice,
  formatPence,
  selectProduct,
  type Option,
  type SelectionSettings,
} from "./select-product"

const CATEGORIES = ["fruit & veg", "meat", "dairy", "bread", "cupboard", "freezer", "other"] as const
const nullable = (schema: object) => ({ anyOf: [schema, { type: "null" }] })
const quantitySchema = nullable({
  type: "object",
  properties: { qty: { type: "number" }, unit: { type: "string", enum: ["g", "ml", "each"] } },
  required: ["qty", "unit"],
  additionalProperties: false,
})

async function askClaude(system: string, content: string, schema: Record<string, unknown>, maxTokens = 8000): Promise<any> {
  const response = await getAnthropicClient().messages.create({
    model: "claude-opus-5-5",
    max_tokens: maxTokens,
    output_config: { effort: "low", format: { type: "json_schema", schema } },
    system,
    messages: [{ role: "user", content }],
  })
  if (response.stop_reason !== "end_turn") throw new Error(`Claude stopped early: ${response.stop_reason}`)
  const block = response.content.find((b) => b.type === "text")
  if (!block || block.type !== "text") throw new Error("Claude gave no answer")
  return JSON.parse(block.text)
}

export interface PickedOption {
  productId: string
  name: string
  packs: number
  costPence: number
  unitPrice: string
  leftover: string | null
  url: string | null
}

function asPicked(o: Option, unit: BaseUnit, byId: Map<string, CatalogueProduct>): PickedOption {
  const product = byId.get(o.candidate.id)
  return {
    productId: o.candidate.id,
    name: o.candidate.name,
    packs: o.packs,
    costPence: o.costPence,
    unitPrice: Number.isFinite(o.unitPricePence) ? displayUnitPrice(o.unitPricePence, unit) : "",
    leftover: o.leftover > 0 && product?.packQty ? `${Math.round(o.leftover)}${unit === "each" ? " left over" : `${unit} left over`}` : null,
    url: product?.url ?? null,
  }
}

// ---------------------------------------------------------------- Shopping note

export interface NoteItem {
  line: string
  name: string
  // What the amount was taken to be, in words
  amount: string
  // Assumptions Claude made, e.g. "you usually buy 2"
  note: string | null
  // Something to decide, with the options as choices
  question: string | null
  // "ok": picked; "choose": a question to answer; "search": no known product, needs a search on Ocado
  status: "ok" | "choose" | "search"
  choice: PickedOption | null
  options: PickedOption[]
  reason: string
}

const NOTE_SYSTEM = `You turn a family's shopping note (copied from a phone) into a shopping list for Ocado, matched to products they already know.

You get the note and a numbered list of Ocado products with pack size, price and how often the family has bought each.

For each thing to buy in the note (skip headings, ticked-off or crossed-out items, and anything that isn't shopping):
- line: the note's text for it.
- name: a short, plain name for what to buy.
- category: how it's kept, from the list.
- quantity: the total amount wanted in g, ml or each, when the note gives one ("2kg potatoes", "6 eggs", "2 milk" = two of the usual milk pack). With no amount, use what the family usually buys (from "usually N") as an amount; failing that, null.
- note: a few words on any assumption you made about the amount ("usually buy 2 × 4 pints"), or null.
- matches: numbers of the listed products that are this thing, best match first. Only products that really are it (any brand or size); not things that merely contain it. Empty when none fit.
- question: when the note is too vague to buy without asking (e.g. "snacks for Nora", "something for dinner Friday", "nappies" with several sizes bought), a short question for the person, and put the products to choose between in matches. Otherwise null. Don't ask about brand or pack size: the app picks the best value.`

export async function readNote(text: string, catalogue: CatalogueProduct[]) {
  const parsed = await askClaude(
    NOTE_SYSTEM,
    `Products:\n${catalogueForPrompt(catalogue)}\n\nShopping note:\n${text.slice(0, 8000)}`,
    {
      type: "object",
      properties: {
        items: {
          type: "array",
          items: {
            type: "object",
            properties: {
              line: { type: "string" },
              name: { type: "string" },
              category: { type: "string", enum: [...CATEGORIES] },
              quantity: quantitySchema,
              note: nullable({ type: "string" }),
              matches: { type: "array", items: { type: "integer" } },
              question: nullable({ type: "string" }),
            },
            required: ["line", "name", "category", "quantity", "note", "matches", "question"],
            additionalProperties: false,
          },
        },
      },
      required: ["items"],
      additionalProperties: false,
    },
  )
  return parsed.items as {
    line: string
    name: string
    category: string
    quantity: Quantity | null
    note: string | null
    matches: number[]
    question: string | null
  }[]
}

export function planNote(
  items: Awaited<ReturnType<typeof readNote>>,
  catalogue: CatalogueProduct[],
  settings: SelectionSettings = DEFAULT_SETTINGS,
): NoteItem[] {
  const byId = new Map(catalogue.map((p) => [p.id, p]))
  return items.map((item) => {
    const products = Array.from(new Set(item.matches))
      .map((n) => catalogue[n])
      .filter((p): p is CatalogueProduct => !!p)
    const amount = item.quantity
      ? `${Math.round(item.quantity.qty * 100) / 100}${item.quantity.unit === "each" ? "" : item.quantity.unit}`
      : "1 pack"
    if (products.length === 0) {
      return {
        line: item.line,
        name: item.name,
        amount,
        note: item.note,
        question: item.question,
        status: "search",
        choice: null,
        options: [],
        reason: "No known product yet: search Ocado for it.",
      }
    }
    const selection = selectProduct(
      { ingredientKey: item.name, category: item.category, quantity: item.quantity, candidates: products.map(catalogueCandidate) },
      settings,
    )
    const unit: BaseUnit = item.quantity?.unit ?? products[0].packUnit ?? "each"
    const options = selection.options
      .filter((o) => o.eligible || item.question)
      .sort((a, b) => a.costPence - b.costPence)
      .map((o) => asPicked(o, unit, byId))
    // A question means the person chooses; the value rule's pick is only a suggestion
    return {
      line: item.line,
      name: item.name,
      amount,
      note: item.note,
      question: item.question,
      status: item.question ? "choose" : selection.choice ? "ok" : "search",
      choice: selection.choice ? asPicked(selection.choice, unit, byId) : null,
      options,
      reason: selection.reason,
    }
  })
}

// ---------------------------------------------------------------- Basket check

export interface BasketSuggestion {
  name: string
  quantity: number
  costPence: number
  // "cheaper": same amount for less; "value": more for a little extra, much cheaper per kg/litre/item
  kind: "cheaper" | "value"
  swap: PickedOption
  savingPence: number
  reason: string
}

export interface BasketCheck {
  items: number
  totalPence: number
  suggestions: BasketSuggestion[]
  // Items with nothing known to compare against
  unchecked: string[]
}

const BASKET_SYSTEM = `You read the text of a family's Ocado basket page (copied from the browser) and match each item to products they already know.

For each product line in the basket:
- name: the product name as shown.
- quantity: how many are in the basket.
- price_pence: the price shown for that line (all of that quantity), in pence. Use the price after any offer shown.
- same: the number of the listed product that is exactly this product, or null.
- pack: the pack size from the name or a typical pack, in g, ml or each, when "same" is null or its pack size is unknown; else null.
- category: how it's kept, from the list.
- alternatives: numbers of listed products that are the same kind of thing and would do the same job (another brand or size of the same food or item), not including "same". Empty when none.

Ignore delivery charges, bag charges, totals, offers banners and recommendations.`

export async function readBasket(text: string, catalogue: CatalogueProduct[]) {
  const parsed = await askClaude(
    BASKET_SYSTEM,
    `Products:\n${catalogueForPrompt(catalogue)}\n\nBasket page:\n${text.slice(0, 30000)}`,
    {
      type: "object",
      properties: {
        items: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              quantity: { type: "integer" },
              price_pence: { type: "integer" },
              same: nullable({ type: "integer" }),
              pack: quantitySchema,
              category: { type: "string", enum: [...CATEGORIES] },
              alternatives: { type: "array", items: { type: "integer" } },
            },
            required: ["name", "quantity", "price_pence", "same", "pack", "category", "alternatives"],
            additionalProperties: false,
          },
        },
      },
      required: ["items"],
      additionalProperties: false,
    },
    12000,
  )
  return parsed.items as {
    name: string
    quantity: number
    price_pence: number
    same: number | null
    pack: Quantity | null
    category: string
    alternatives: number[]
  }[]
}

/** Smallest saving worth mentioning, in pence */
const MIN_SAVING = 15

export function checkBasket(
  items: Awaited<ReturnType<typeof readBasket>>,
  catalogue: CatalogueProduct[],
  settings: SelectionSettings = DEFAULT_SETTINGS,
): BasketCheck {
  const byId = new Map(catalogue.map((p) => [p.id, p]))
  const suggestions: BasketSuggestion[] = []
  const unchecked: string[] = []
  let total = 0
  for (const item of items) {
    if (item.quantity <= 0) continue
    total += item.price_pence
    const known = item.same !== null ? catalogue[item.same] : undefined
    const packQty = known?.packQty ?? item.pack?.qty ?? null
    const packUnit = known?.packUnit ?? item.pack?.unit ?? null
    const alternatives = Array.from(new Set(item.alternatives))
      .map((n) => catalogue[n])
      .filter((p): p is CatalogueProduct => !!p && p.id !== known?.id && !!p.packQty && !!p.packUnit)
    if (!packQty || !packUnit || alternatives.length === 0) {
      unchecked.push(item.name)
      continue
    }
    // The basket's own item, at the price in the basket now
    const current = { id: "basket", name: item.name, pricePence: Math.round(item.price_pence / item.quantity), packQty, packUnit }
    const need: Quantity = { qty: packQty * item.quantity, unit: packUnit }
    const selection = selectProduct(
      { ingredientKey: item.name, category: item.category, quantity: need, candidates: [current, ...alternatives.map(catalogueCandidate)] },
      settings,
    )
    const mine = selection.options.find((o) => o.candidate.id === "basket")
    if (!mine) continue
    // Cheapest way to get the same amount, and the rule's pick (which may be a bigger, better-value pack)
    const cheapest = selection.options
      .filter((o) => o.eligible && o.candidate.id !== "basket")
      .sort((a, b) => a.costPence - b.costPence)[0]
    if (cheapest && mine.costPence - cheapest.costPence >= MIN_SAVING) {
      suggestions.push({
        name: item.name,
        quantity: item.quantity,
        costPence: item.price_pence,
        kind: "cheaper",
        swap: asPicked(cheapest, packUnit, byId),
        savingPence: mine.costPence - cheapest.costPence,
        reason: `${formatPence(cheapest.costPence)} for at least the same amount, instead of ${formatPence(mine.costPence)}.`,
      })
      continue
    }
    const pick = selection.choice
    if (pick && pick.candidate.id !== "basket" && pick.unitPricePence < mine.unitPricePence * 0.85) {
      suggestions.push({
        name: item.name,
        quantity: item.quantity,
        costPence: item.price_pence,
        kind: "value",
        swap: asPicked(pick, packUnit, byId),
        savingPence: 0,
        reason: `${displayUnitPrice(pick.unitPricePence, packUnit)} instead of ${displayUnitPrice(mine.unitPricePence, packUnit)}, for ${formatPence(pick.costPence - mine.costPence)} more now.`,
      })
    }
  }
  suggestions.sort((a, b) => b.savingPence - a.savingPence)
  return { items: items.length, totalPence: total, suggestions, unchecked }
}
