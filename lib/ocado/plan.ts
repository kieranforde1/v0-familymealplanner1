// Turns a week's needs plus the known Ocado products into a basket plan.
// Pure: no database access, so it can be tested and reused by the extension.

import type { Need } from "../shopping/aggregate"
import type { BaseUnit, Quantity } from "../utils/quantity"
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
  // Left over after the recipes, in the need's unit (0 when unknown)
  leftover: number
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
  // Amount the recipes take from the pantry, and that pantry item
  fromPantry: Quantity | null
  pantryItemId: string | null
  // Unit that `leftover` amounts are in
  unit: BaseUnit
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
    leftover: number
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

export function planItem(
  need: Need,
  products: LinkedProduct[],
  settings: SelectionSettings = DEFAULT_SETTINGS,
  weekly?: Quantity,
): PlanItem {
  const usable = products.filter((p) => p.status !== "blocked")
  // Weekly use only counts when it's in the same unit as this week's amount
  const weeklyUse = weekly && need.quantity && weekly.unit === need.quantity.unit ? weekly.qty : undefined
  const selection = selectProduct(
    {
      ingredientKey: need.key,
      category: need.category,
      quantity: need.quantity,
      candidates: usable.map(toCandidate),
      weeklyUse,
    },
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
      leftover: o.leftover,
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
        leftover: 0,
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
    fromPantry: need.fromPantry ?? null,
    pantryItemId: need.pantryItemId ?? null,
    unit,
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
            leftover: selection.choice.leftover,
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
  weeklyUsage: Map<string, Quantity> = new Map(),
): PlanItem[] {
  return needs
    .map((n) => planItem(n, productsByKey.get(n.key) ?? [], settings, weeklyUsage.get(n.key)))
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
  return {
    productId: o.productId,
    name: o.name,
    sku: o.sku,
    url: o.url,
    packs: o.packs,
    costPence: o.costPence,
    unitPrice: o.unitPrice,
    leftover: o.leftover,
  }
}

export interface PantryChange {
  ingredientKey: string
  name: string
  pantryItemId: string | null
  // Positive: add this much (leftovers). Negative: the recipes use this much up.
  delta: number
  unit: BaseUnit
}

/**
 * What buying this basket and cooking the week does to the pantry: leftovers
 * of things that keep are added, and amounts the recipes take from the pantry
 * are used up. Fresh and chilled leftovers aren't tracked; they won't last
 * until the next shop. With `addLeftovers` false (deliveries already go into
 * stock), only the amounts used are taken off.
 */
export function pantryChanges(items: PlanItem[], keeps: (category: string) => boolean, addLeftovers = true): PantryChange[] {
  const changes: PantryChange[] = []
  for (const i of items) {
    if (i.fromPantry && i.pantryItemId) {
      changes.push({ ingredientKey: i.ingredientKey, name: i.name, pantryItemId: i.pantryItemId, delta: -i.fromPantry.qty, unit: i.fromPantry.unit })
    }
    if (addLeftovers && !i.skip && i.choice && i.choice.leftover > 0 && keeps(i.category)) {
      changes.push({ ingredientKey: i.ingredientKey, name: i.name, pantryItemId: i.pantryItemId, delta: i.choice.leftover, unit: i.unit })
    }
  }
  return changes
}
