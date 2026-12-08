// Picks which product to buy for one ingredient.
//
// The rule: buy whatever is cheapest per gram / ml / item, unless that means
// spending a lot more than the cheapest way of getting enough. Concretely:
//
//   1. For each product, work out how many packs cover the amount needed and
//      what that costs (using a multibuy price where the pack count qualifies).
//   2. The cheapest of those totals is the baseline.
//   3. A product may only be picked if its total is within `headroom` of the
//      baseline, where headroom = max(fixed £ amount, % of baseline). Both
//      depend on how long the food keeps.
//   4. Perishable food also has an overbuy cap: don't buy more than N times
//      what's needed, unless no product comes in a smaller amount.
//   5. Of the products left, pick the lowest unit price. Ties go to less
//      waste, then the lower total.
//
// A product marked "preferred" for the ingredient is always picked if it's
// available and can be compared.

import { convertQuantity, type BaseUnit, type Quantity } from "../utils/quantity"

export type ShelfLife = "fresh" | "chilled" | "long-life"

export interface CategoryRule {
  // Allowed spend above the baseline, in pence.
  headroomPence: number
  // Allowed spend above the baseline, as a fraction of the baseline (0.5 = 50%).
  headroomPercent: number
  // Don't buy more than this many times the amount needed. null = no cap.
  overbuyFactor: number | null
  // For things you use regularly: allow spending what the next N weeks' use
  // would cost anyway, so a bigger, better-value pack can win. 0 = off.
  futureWeeks?: number
}

export interface SelectionSettings {
  rules: Record<ShelfLife, CategoryRule>
  // Never buy more than this many packs of one product.
  maxPacks: number
}

export const DEFAULT_SETTINGS: SelectionSettings = {
  rules: {
    "long-life": { headroomPence: 150, headroomPercent: 0.75, overbuyFactor: null, futureWeeks: 8 },
    chilled: { headroomPence: 75, headroomPercent: 0.4, overbuyFactor: 2.5, futureWeeks: 0 },
    fresh: { headroomPence: 50, headroomPercent: 0.25, overbuyFactor: 2, futureWeeks: 0 },
  },
  maxPacks: 6,
}

// The app's ingredient categories → how long they keep.
export function shelfLifeFor(category: string): ShelfLife {
  const c = category.toLowerCase()
  if (c === "fruit & veg") return "fresh"
  if (c === "meat" || c === "dairy" || c === "bread") return "chilled"
  return "long-life"
}

export interface Multibuy {
  // "3 for £5": count 3, pricePence 500
  count: number
  pricePence: number
}

export interface Candidate {
  id: string
  name: string
  pricePence: number
  packQty: number
  packUnit: BaseUnit
  multibuy?: Multibuy | null
  preferred?: boolean
  available?: boolean
}

export interface Option {
  candidate: Candidate
  packs: number
  costPence: number
  // Amount bought, in the need's unit
  bought: number
  // Price per need unit, in pence (per 1 g / 1 ml / 1 item)
  unitPricePence: number
  leftover: number
  eligible: boolean
  // Why it was ruled out, when it was
  excludedBecause?: string
}

export interface Selection {
  choice: Option | null
  baselinePence: number | null
  options: Option[]
  reason: string
}

export interface SelectionInput {
  ingredientKey: string
  category: string
  // null when the recipes gave no usable amount ("to taste"): one pack is enough
  quantity: Quantity | null
  candidates: Candidate[]
  // How much of this you use in a typical week, from past plans, in the same unit as `quantity`
  weeklyUse?: number
}

export function costFor(c: Candidate, packs: number): number {
  if (c.multibuy && c.multibuy.count > 1 && packs >= c.multibuy.count) {
    const deals = Math.floor(packs / c.multibuy.count)
    const rest = packs % c.multibuy.count
    return deals * c.multibuy.pricePence + rest * c.pricePence
  }
  return packs * c.pricePence
}

export function formatPence(p: number): string {
  return p < 100 ? `${Math.round(p)}p` : `£${(p / 100).toFixed(2)}`
}

function unitLabel(unit: BaseUnit): string {
  return unit === "g" ? "kg" : unit === "ml" ? "litre" : "item"
}

// Unit price per kg / litre / item for display
export function displayUnitPrice(unitPricePence: number, unit: BaseUnit): string {
  const per = unit === "each" ? unitPricePence : unitPricePence * 1000
  return `${formatPence(per)}/${unitLabel(unit)}`
}

export function selectProduct(input: SelectionInput, settings: SelectionSettings = DEFAULT_SETTINGS): Selection {
  const rule = settings.rules[shelfLifeFor(input.category)]
  const usable = input.candidates.filter((c) => c.available !== false && c.pricePence > 0 && c.packQty > 0)

  if (usable.length === 0) {
    return { choice: null, baselinePence: null, options: [], reason: "No products to choose from yet." }
  }

  // Work in the need's unit. With no quantity, use the most common pack unit.
  const needUnit: BaseUnit = input.quantity?.unit ?? usable[0].packUnit
  const needQty = input.quantity?.qty ?? 0

  const options: Option[] = []
  for (const c of usable) {
    const packAsNeed = convertQuantity({ qty: c.packQty, unit: c.packUnit }, needUnit, input.ingredientKey)
    if (!packAsNeed || packAsNeed.qty <= 0) {
      options.push({
        candidate: c,
        packs: 0,
        costPence: 0,
        bought: 0,
        unitPricePence: Infinity,
        leftover: 0,
        eligible: false,
        excludedBecause: `Sold by ${c.packUnit === "each" ? "the item" : c.packUnit}, which can't be compared with the amount needed`,
      })
      continue
    }
    const packs = Math.max(1, Math.ceil(needQty / packAsNeed.qty - 1e-9))
    const costPence = costFor(c, packs)
    const bought = packs * packAsNeed.qty
    options.push({
      candidate: c,
      packs,
      costPence,
      bought,
      unitPricePence: costPence / bought,
      leftover: Math.max(0, bought - needQty),
      eligible: true,
    })
  }

  const comparable = options.filter((o) => o.eligible)
  if (comparable.length === 0) {
    return { choice: null, baselinePence: null, options, reason: "None of the products can be compared with the amount needed." }
  }

  for (const o of comparable) {
    if (o.packs > settings.maxPacks) {
      o.eligible = false
      o.excludedBecause = `Would need ${o.packs} packs`
    }
  }
  // If the cap ruled out everything, allow them back rather than buy nothing
  if (!comparable.some((o) => o.eligible)) for (const o of comparable) {
    o.eligible = true
    o.excludedBecause = undefined
  }

  const preferred = comparable.find((o) => o.eligible && o.candidate.preferred)
  const pool = comparable.filter((o) => o.eligible)
  const baseline = Math.min(...pool.map((o) => o.costPence))

  if (preferred) {
    return {
      choice: preferred,
      baselinePence: baseline,
      options,
      reason: "Your preferred product for this ingredient.",
    }
  }

  // Expected use over the coming weeks, valued at the per-unit price of the
  // cheapest option: money that would be spent anyway, buying it again later
  const future = input.quantity && input.weeklyUse ? input.weeklyUse * (rule.futureWeeks ?? 0) : 0
  const baselineOption = pool.reduce((a, b) => (b.costPence < a.costPence ? b : a))
  const usualHeadroom = Math.max(rule.headroomPence, rule.headroomPercent * baseline)
  const headroom = Math.max(usualHeadroom, future * baselineOption.unitPricePence)
  const usageRaisedLimit = headroom > usualHeadroom + 1e-9
  const limit = baseline + headroom
  const smallestBought = Math.min(...pool.map((o) => o.bought))
  const cap =
    rule.overbuyFactor !== null && needQty > 0 ? Math.max(rule.overbuyFactor * needQty + future, smallestBought) : Infinity

  for (const o of pool) {
    if (o.costPence > limit + 1e-9) {
      o.eligible = false
      o.excludedBecause = `Costs ${formatPence(o.costPence)}, more than ${formatPence(limit)} (cheapest option ${formatPence(baseline)} + ${formatPence(headroom)})`
    } else if (o.bought > cap + 1e-9) {
      o.eligible = false
      o.excludedBecause = `Buys ${Math.round(o.bought / Math.max(needQty, 1e-9))}× what's needed, and it doesn't keep`
    }
  }

  const eligible = pool.filter((o) => o.eligible)
  eligible.sort(
    (a, b) =>
      a.unitPricePence - b.unitPricePence || a.leftover - b.leftover || a.costPence - b.costPence,
  )
  const choice = eligible[0]

  let reason: string
  const cheapest = pool.reduce((a, b) => (b.costPence < a.costPence ? b : a))
  const bestValue = pool.reduce((a, b) => (b.unitPricePence < a.unitPricePence ? b : a))
  if (eligible.length === 1 && pool.length === 1) {
    reason = "The only product available."
  } else if (choice === bestValue) {
    reason =
      choice === cheapest
        ? "Cheapest overall and cheapest per unit."
        : `Best value per ${unitLabel(needUnit)}, and within ${formatPence(headroom)} of the cheapest option.`
  } else {
    reason = `Best value per ${unitLabel(needUnit)} within ${formatPence(headroom)} of the cheapest option (${formatPence(baseline)}). ${bestValue.candidate.name} is cheaper per ${unitLabel(needUnit)} but ${bestValue.excludedBecause ? bestValue.excludedBecause.charAt(0).toLowerCase() + bestValue.excludedBecause.slice(1) : "was ruled out"}.`
  }

  if (usageRaisedLimit && choice.costPence > baseline + usualHeadroom + 1e-9) {
    reason += ` You use about ${formatAmount(input.weeklyUse!, needUnit)} a week, so a bigger pack is worth it.`
  }

  return { choice, baselinePence: baseline, options, reason }
}

function formatAmount(qty: number, unit: BaseUnit): string {
  if (unit === "each") return `${Math.round(qty * 10) / 10}`
  return `${Math.round(qty)} ${unit}`
}
