// Spending trends and money-saving ideas from Ocado orders. Pure functions: the route loads the data.

import { categorizeIngredient } from "@/lib/utils/categorize"
import { ingredientKey } from "@/lib/utils/ingredient-matcher"

export interface InsightOrder {
  delivery_date: string
  total_pence: number | null
  final_total_pence: number | null
  lines: { product_name: string; quantity: number; price_pence: number }[]
  returns: { product_name: string; quantity: number; unit_price_pence: number }[]
}

export interface InsightProfile {
  product_name: string
  ingredient_key: string | null
  category: string
  pack_qty: number | null
  pack_unit: string | null
  brand: string | null
  own_label: boolean
}

export interface Insights {
  weeks: { weekStart: string; pence: number }[]
  averageWeekPence: number | null
  // The last trendWeeks weeks against the same number before, as a fraction (0.1 = 10% more)
  trend: number | null
  trendWeeks: number
  categories: { category: string; pence: number; share: number }[]
  topProducts: { name: string; pence: number; times: number }[]
  priceChanges: { name: string; fromPence: number; toPence: number; change: number }[]
  swaps: { from: string; to: string; savingPerYearPence: number }[]
  returns: { count: number; pence: number; often: { name: string; times: number }[] }
  regulars: { name: string; share: number; quantity: number; pence: number }[]
  waste: { count: number; pence: number }
  // Share of food spend that was for the meal plan (set by loadInsights)
  plan?: PlanSpend | null
}

const DAY = 86400000

/** Monday of the week the date is in */
export function weekStart(date: string): string {
  const d = new Date(`${date}T12:00:00Z`)
  const back = (d.getUTCDay() + 6) % 7
  return new Date(d.getTime() - back * DAY).toISOString().slice(0, 10)
}

function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T12:00:00Z`) + days * DAY).toISOString().slice(0, 10)
}

/** Lines less what went back at the door */
function netLines(o: InsightOrder) {
  const returned = new Map<string, number>()
  for (const r of o.returns) returned.set(r.product_name, (returned.get(r.product_name) ?? 0) + r.quantity)
  return o.lines
    .map((l) => {
      const back = Math.min(returned.get(l.product_name) ?? 0, l.quantity)
      if (back) returned.set(l.product_name, (returned.get(l.product_name) ?? 0) - back)
      const quantity = l.quantity - back
      return { ...l, quantity, price_pence: l.quantity ? Math.round((l.price_pence * quantity) / l.quantity) : 0 }
    })
    .filter((l) => l.quantity > 0)
}

function orderPence(o: InsightOrder): number {
  if (o.final_total_pence != null) return o.final_total_pence
  if (o.total_pence != null) {
    const back = o.returns.reduce((a, r) => a + r.quantity * r.unit_price_pence, 0)
    return o.total_pence - back
  }
  return netLines(o).reduce((a, l) => a + l.price_pence, 0)
}

export function buildInsights(
  orders: InsightOrder[],
  profiles: Map<string, InsightProfile>,
  binned: { product_name: string; quantity: number }[],
  today: string,
): Insights {
  const delivered = [...orders].sort((a, b) => a.delivery_date.localeCompare(b.delivery_date))

  // Spend per week, last 26 weeks, gaps included
  const thisWeek = weekStart(today)
  const perWeek = new Map<string, number>()
  for (const o of delivered) perWeek.set(weekStart(o.delivery_date), (perWeek.get(weekStart(o.delivery_date)) ?? 0) + orderPence(o))
  const weeks: Insights["weeks"] = []
  for (let i = 25; i >= 0; i--) {
    const w = addDays(thisWeek, -7 * i)
    weeks.push({ weekStart: w, pence: perWeek.get(w) ?? 0 })
  }
  const firstWeek = delivered.length ? weekStart(delivered[0].delivery_date) : null
  const counted = weeks.filter((w) => firstWeek && w.weekStart >= firstWeek && w.weekStart < thisWeek)
  const averageWeekPence = counted.length ? Math.round(counted.reduce((a, w) => a + w.pence, 0) / counted.length) : null
  // 8 weeks against 8 once there's enough history: with 4, one week with no
  // delivery (a Friday order, then a Thursday one) swings it by a quarter
  const trendWeeks = counted.length >= 16 ? 8 : 4
  const lastN = counted.slice(-trendWeeks)
  const prevN = counted.slice(-2 * trendWeeks, -trendWeeks)
  const sum = (ws: typeof weeks) => ws.reduce((a, w) => a + w.pence, 0)
  const trend = prevN.length === trendWeeks && sum(prevN) > 0 ? sum(lastN) / sum(prevN) - 1 : null

  // The last 12 weeks, for categories, top products and swaps
  const since = addDays(thisWeek, -84)
  const recent = delivered.filter((o) => o.delivery_date >= since)
  const recentLines = recent.flatMap(netLines)

  const byCategory = new Map<string, number>()
  const byProduct = new Map<string, { pence: number; times: number; quantity: number }>()
  for (const l of recentLines) {
    const category = profiles.get(l.product_name)?.category ?? "not sorted yet"
    byCategory.set(category, (byCategory.get(category) ?? 0) + l.price_pence)
    const p = byProduct.get(l.product_name) ?? { pence: 0, times: 0, quantity: 0 }
    p.pence += l.price_pence
    p.times += 1
    p.quantity += l.quantity
    byProduct.set(l.product_name, p)
  }
  const categoryTotal = Array.from(byCategory.values()).reduce((a, b) => a + b, 0)
  const categories = Array.from(byCategory, ([category, pence]) => ({
    category,
    pence,
    share: categoryTotal ? pence / categoryTotal : 0,
  })).sort((a, b) => b.pence - a.pence)

  const topProducts = Array.from(byProduct, ([name, p]) => ({ name, pence: p.pence, times: p.times }))
    .sort((a, b) => b.pence - a.pence)
    .slice(0, 10)

  // Price per item, first and latest time bought (free items left out)
  const history = new Map<string, { date: string; unit: number }[]>()
  for (const o of delivered) {
    for (const l of o.lines) {
      if (l.price_pence <= 0 || l.quantity <= 0) continue
      const list = history.get(l.product_name) ?? []
      list.push({ date: o.delivery_date, unit: l.price_pence / l.quantity })
      history.set(l.product_name, list)
    }
  }
  const priceChanges = Array.from(history)
    .filter(([, h]) => h.length >= 3)
    .map(([name, h]) => {
      const from = h[0].unit
      const to = h[h.length - 1].unit
      return { name, fromPence: Math.round(from), toPence: Math.round(to), change: to / from - 1 }
    })
    .filter((p) => Math.abs(p.change) >= 0.1 && Math.abs(p.toPence - p.fromPence) >= 20)
    .sort((a, b) => b.change - a.change)
    .slice(0, 10)

  // Own-label swaps: a branded product and an Ocado own-range one bought for the same ingredient
  const latestUnit = (name: string) => {
    const h = history.get(name)
    return h ? h[h.length - 1].unit : null
  }
  const perAmount = (name: string) => {
    const p = profiles.get(name)
    const unit = latestUnit(name)
    return p?.pack_qty && p.pack_unit && unit ? { price: unit / Number(p.pack_qty), unit: p.pack_unit } : null
  }
  const ownByIngredient = new Map<string, string[]>()
  for (const p of profiles.values()) {
    if (p.own_label && p.ingredient_key && history.has(p.product_name)) {
      ownByIngredient.set(p.ingredient_key, [...(ownByIngredient.get(p.ingredient_key) ?? []), p.product_name])
    }
  }
  const swaps: Insights["swaps"] = []
  for (const [name, p] of byProduct) {
    const profile = profiles.get(name)
    if (!profile || profile.own_label || !profile.ingredient_key || !profile.pack_qty) continue
    const mine = perAmount(name)
    if (!mine) continue
    let best: { to: string; price: number } | null = null
    for (const own of ownByIngredient.get(profile.ingredient_key) ?? []) {
      const theirs = perAmount(own)
      if (theirs && theirs.unit === mine.unit && theirs.price < mine.price && (!best || theirs.price < best.price)) {
        best = { to: own, price: theirs.price }
      }
    }
    if (!best) continue
    // Spend over 12 weeks, scaled to a year
    const amount = p.quantity * Number(profile.pack_qty)
    const saving = Math.round((mine.price - best.price) * amount * (52 / 12))
    if (saving >= 500) swaps.push({ from: name, to: best.to, savingPerYearPence: saving })
  }
  swaps.sort((a, b) => b.savingPerYearPence - a.savingPerYearPence)

  // Doorstep returns and unavailable items
  const returnTimes = new Map<string, number>()
  let returnCount = 0
  let returnPence = 0
  for (const o of recent) {
    for (const r of o.returns) {
      returnCount += r.quantity
      returnPence += r.quantity * r.unit_price_pence
      returnTimes.set(r.product_name, (returnTimes.get(r.product_name) ?? 0) + 1)
    }
  }
  const often = Array.from(returnTimes, ([name, times]) => ({ name, times }))
    .filter((r) => r.times >= 2)
    .sort((a, b) => b.times - a.times)
    .slice(0, 5)

  // Regulars: in at least half of the last 8 deliveries
  const last8 = delivered.slice(-8)
  const seen = new Map<string, { orders: number; quantity: number; pence: number }>()
  for (const o of last8) {
    for (const l of netLines(o)) {
      const s = seen.get(l.product_name) ?? { orders: 0, quantity: 0, pence: 0 }
      s.orders += 1
      s.quantity += l.quantity
      s.pence += l.price_pence
      seen.set(l.product_name, s)
    }
  }
  const regulars = last8.length >= 3
    ? Array.from(seen, ([name, s]) => ({
        name,
        share: s.orders / last8.length,
        quantity: Math.max(1, Math.round(s.quantity / s.orders)),
        pence: Math.round(s.pence / s.orders),
      }))
        .filter((r) => r.share >= 0.5)
        .sort((a, b) => b.share - a.share || b.pence - a.pence)
    : []

  // Waste: binned stock, priced at what it last cost
  let wastePence = 0
  for (const b of binned) wastePence += Math.round((latestUnit(b.product_name) ?? 0) * Math.max(1, b.quantity || 1))

  return {
    weeks,
    averageWeekPence,
    trend,
    trendWeeks,
    categories,
    topProducts,
    priceChanges,
    swaps: swaps.slice(0, 8),
    returns: { count: returnCount, pence: returnPence, often },
    regulars,
    waste: { count: binned.length, pence: wastePence },
  }
}

// Not food, so left out of the meal-plan share
const NOT_FOOD = new Set(["household", "toiletries & health"])

export interface PlanSpend {
  // Orders that had a meal plan to compare against
  orders: number
  foodPence: number
  planPence: number
  share: number
  // Where the rest went, biggest first
  otherCategories: { category: string; pence: number }[]
}

/**
 * How much of the food in each order was for the week's meal plan. `planned` gives, per
 * delivery date, the ingredient keys of the recipes planned for that week (orders with
 * no plan are left out). Ingredient keys must already be normalised.
 */
const KIND_WORD = /^(red|green|yellow|orange|white|brown|pork|beef|cumberland|lincolnshire|herby|italian|lean|thick|mild|mature|strong|baby|large|small) /

function withoutKind(key: string): string {
  let k = key
  while (KIND_WORD.test(k)) k = k.replace(KIND_WORD, "")
  return k
}

/**
 * Whether a bought product (by ingredient key) is for one of the planned
 * ingredients. Lenient: "red pepper" counts mixed peppers, "chicken" counts
 * thighs or breasts, "beef or pork mince" counts either mince.
 */
export function forPlan(productKey: string, planned: Set<string>): boolean {
  if (planned.has(productKey)) return true
  const product = withoutKind(productKey)
  const productWords = new Set(productKey.split(" "))
  for (const key of planned) {
    for (const name of alternatives(key)) {
      if (name === productKey || withoutKind(name) === product) return true
      // A generic meat or fish ("chicken") covers its cuts ("chicken thigh")
      const words = name.split(" ")
      if (categorizeIngredient(name) === "meat" && words.every((w) => productWords.has(w))) return true
    }
  }
  return false
}

// "beef or pork mince" is beef mince or pork mince
function alternatives(key: string): string[] {
  const parts = key.split(/ or | \/ /)
  if (parts.length === 1) return [key]
  if (parts.length === 2 && !parts[0].includes(" ") && parts[1].includes(" ")) {
    parts[0] = `${parts[0]} ${parts[1].split(" ").pop()}`
  }
  return parts.map(ingredientKey)
}

export function planSpend(
  orders: InsightOrder[],
  profiles: Map<string, InsightProfile>,
  planned: Map<string, Set<string>>,
): PlanSpend | null {
  let count = 0
  let food = 0
  let plan = 0
  const other = new Map<string, number>()
  for (const order of orders) {
    const keys = planned.get(order.delivery_date)
    if (!keys || keys.size === 0) continue
    count++
    for (const line of netLines(order)) {
      const profile = profiles.get(line.product_name)
      const category = profile?.category ?? "other"
      if (NOT_FOOD.has(category)) continue
      food += line.price_pence
      if (profile?.ingredient_key && forPlan(profile.ingredient_key, keys)) plan += line.price_pence
      else other.set(category, (other.get(category) ?? 0) + line.price_pence)
    }
  }
  if (count === 0 || food === 0) return null
  return {
    orders: count,
    foodPence: food,
    planPence: plan,
    share: plan / food,
    otherCategories: Array.from(other, ([category, pence]) => ({ category, pence }))
      .sort((a, b) => b.pence - a.pence)
      .slice(0, 4),
  }
}
