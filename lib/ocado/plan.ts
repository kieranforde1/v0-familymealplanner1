// Turns a week's needs plus the known Ocado products into a basket plan.
// Pure: no database access, so it can be tested and reused by the extension.

import type { Need } from "../shopping/aggregate"
import type { BaseUnit } from "../utils/quantity"
import {
  DEFAULT_SETTINGS,
  displayUnitPrice,
  selectProduct,
  type Candidate,
  type SelectionSettings,
} from "./select-product"

export type LinkStatus = "preferred" | "allowed" | "blocked"

export interface ProductRow {
  id: string
  sku: string | null
  name: string
  url: string | null
  pack_qty: number
  pack_unit: BaseUnit
  price_pence: number
  multibuy_count: number | null
  multibuy_price_pence: number | null
  available: boolean
  updated_at?: string
}

export interface LinkedProduct extends ProductRow {
  link_id: string
  status: LinkStatus
}

export interface PlanOption {
  productId: string
  linkId: string
  name: string
  sku: string | null
  url: string | null
  status: LinkStatus
  packs: number
  costPence: number
  unitPrice: string
  eligible: boolean
  excludedBecause?: string
}

export interface PlanItem {
  ingredientKey: string
  name: string
  category: string
  amount: string
  recipes: string[]
  inPantry: boolean
  // Left out of the basket: in the pantry, or switched off by the user
  skip: boolean
  choice: {
    productId: string
    name: string
    sku: string | null
    url: string | null
    packs: number
    costPence: number
    unitPrice: string
  } | null
  // Set when the user picked a product by hand
  manual?: boolean
  reason: string
  options: PlanOption[]
}

export function toCandidate(p: LinkedProduct): Candidate {
  return {
    id: p.id,
    name: p.name,
    pricePence: p.price_pence,
    packQty: Number(p.pack_qty),
    packUnit: p.pack_unit,
    multibuy:
      p.multibuy_count && p.multibuy_price_pence ? { count: p.multibuy_count, pricePence: p.multibuy_price_pence } : null,
    preferred: p.status === "preferred",
    available: p.available,
  }
}

export function planItem(need: Need, products: LinkedProduct[], settings: SelectionSettings = DEFAULT_SETTINGS): PlanItem {
  const usable = products.filter((p) => p.status !== "blocked")
  const selection = selectProduct(
    { ingredientKey: need.key, category: need.category, quantity: need.quantity, candidates: usable.map(toCandidate) },
    settings,
  )
  const unit: BaseUnit = need.quantity?.unit ?? usable[0]?.pack_unit ?? "g"
  const byId = new Map(products.map((p) => [p.id, p]))

  const options: PlanOption[] = selection.options.map((o) => {
    const p = byId.get(o.candidate.id)!
    return {
      productId: p.id,
      linkId: p.link_id,
      name: p.name,
      sku: p.sku,
      url: p.url,
      status: p.status,
      packs: o.packs,
      costPence: o.costPence,
      unitPrice: Number.isFinite(o.unitPricePence) ? displayUnitPrice(o.unitPricePence, unit) : "–",
      eligible: o.eligible,
      excludedBecause: o.excludedBecause,
    }
  })
  // Show blocked products too, so they can be unblocked
  for (const p of products) {
    if (p.status === "blocked") {
      options.push({
        productId: p.id,
        linkId: p.link_id,
        name: p.name,
        sku: p.sku,
        url: p.url,
        status: p.status,
        packs: 0,
        costPence: 0,
        unitPrice: "–",
        eligible: false,
        excludedBecause: "Blocked",
      })
    }
  }

  const chosen = selection.choice ? byId.get(selection.choice.candidate.id)! : null
  return {
    ingredientKey: need.key,
    name: need.name,
    category: need.category,
    amount: need.display,
    recipes: need.recipes,
    inPantry: need.inPantry,
    skip: need.inPantry,
    choice:
      chosen && selection.choice
        ? {
            productId: chosen.id,
            name: chosen.name,
            sku: chosen.sku,
            url: chosen.url,
            packs: selection.choice.packs,
            costPence: selection.choice.costPence,
            unitPrice: displayUnitPrice(selection.choice.unitPricePence, unit),
          }
        : null,
    reason: selection.reason,
    options,
  }
}

export function buildPlan(
  needs: Need[],
  productsByKey: Map<string, LinkedProduct[]>,
  settings: SelectionSettings = DEFAULT_SETTINGS,
): PlanItem[] {
  return needs
    .map((n) => planItem(n, productsByKey.get(n.key) ?? [], settings))
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))
}

export function planTotal(items: PlanItem[]): number {
  return items.reduce((sum, i) => sum + (!i.skip && i.choice ? i.choice.costPence : 0), 0)
}

/** Plain-text version of the plan, e.g. to hand to Claude in Chrome. */
export function planAsText(items: PlanItem[]): string {
  const lines = items
    .filter((i) => !i.skip && i.choice)
    .map((i) => {
      const c = i.choice!
      const where = c.url ? ` — ${c.url}` : c.sku ? ` — SKU ${c.sku}` : ""
      return `- ${c.packs} × ${c.name}${where}`
    })
  return lines.join("\n")
}

/**
 * Keeps the user's changes from an earlier version of the plan: items they
 * switched off or on, and products they picked by hand (if still on offer).
 */
export function carryOverChoices(fresh: PlanItem[], previous: PlanItem[]): PlanItem[] {
  const before = new Map(previous.map((i) => [i.ingredientKey, i]))
  return fresh.map((item) => {
    const old = before.get(item.ingredientKey)
    if (!old) return item
    let next: PlanItem = { ...item, skip: old.skip }
    if (old.manual && old.choice) {
      const option = item.options.find((o) => o.productId === old.choice!.productId && o.packs > 0)
      if (option) next = { ...next, manual: true, reason: "Picked by hand.", choice: optionAsChoice(option) }
    }
    return next
  })
}

export function optionAsChoice(o: PlanOption): NonNullable<PlanItem["choice"]> {
  return { productId: o.productId, name: o.name, sku: o.sku, url: o.url, packs: o.packs, costPence: o.costPence, unitPrice: o.unitPrice }
}
