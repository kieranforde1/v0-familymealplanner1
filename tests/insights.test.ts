import { describe, expect, it } from "vitest"
import { buildInsights, weekStart, type InsightOrder, type InsightProfile } from "@/lib/orders/insights"

const profile = (p: Partial<InsightProfile> & { product_name: string }): InsightProfile => ({
  ingredient_key: null,
  category: "cupboard",
  pack_qty: null,
  pack_unit: null,
  brand: null,
  own_label: false,
  ...p,
})

function order(date: string, lines: [string, number, number][], returns: [string, number, number][] = []): InsightOrder {
  return {
    delivery_date: date,
    total_pence: null,
    final_total_pence: null,
    lines: lines.map(([product_name, quantity, price_pence]) => ({ product_name, quantity, price_pence })),
    returns: returns.map(([product_name, quantity, unit_price_pence]) => ({ product_name, quantity, unit_price_pence })),
  }
}

describe("weekStart", () => {
  it("gives the Monday", () => {
    expect(weekStart("2026-09-19")).toBe("2026-09-14") // Saturday
    expect(weekStart("2026-09-14")).toBe("2026-09-14")
    expect(weekStart("2026-09-20")).toBe("2026-09-14") // Sunday
  })
})

describe("buildInsights", () => {
  const profiles = new Map(
    [
      profile({ product_name: "Heinz Beans", ingredient_key: "baked beans", pack_qty: 400, pack_unit: "g", brand: "Heinz" }),
      profile({ product_name: "Ocado Beans", ingredient_key: "baked beans", pack_qty: 400, pack_unit: "g", own_label: true }),
      profile({ product_name: "Wipes", category: "baby & kids" }),
    ].map((p) => [p.product_name, p]),
  )
  const orders = [
    order("2026-11-02", [["Heinz Beans", 4, 600], ["Wipes", 3, 300], ["Ocado Beans", 1, 50]]),
    order("2026-11-09", [["Heinz Beans", 4, 600], ["Wipes", 3, 300]]),
    order("2026-11-16", [["Heinz Beans", 4, 720], ["Wipes", 3, 300]], [["Wipes", 1, 100]]),
    order("2026-11-23", [["Heinz Beans", 4, 720]]),
  ]
  const insights = buildInsights(orders, profiles, [{ product_name: "Wipes", quantity: 1 }], "2026-11-30")

  it("adds up spend per week, less returns", () => {
    const w = Object.fromEntries(insights.weeks.map((x) => [x.weekStart, x.pence]))
    expect(w["2026-11-02"]).toBe(950)
    expect(w["2026-11-16"]).toBe(920)
    expect(insights.averageWeekPence).toBe(Math.round((950 + 900 + 920 + 720) / 4))
  })

  it("splits spend by category", () => {
    expect(insights.categories[0].category).toBe("cupboard")
    expect(insights.categories.find((c) => c.category === "baby & kids")?.pence).toBe(800)
  })

  it("spots a price rise", () => {
    expect(insights.priceChanges[0]).toMatchObject({ name: "Heinz Beans", fromPence: 150, toPence: 180 })
  })

  it("suggests the own-label swap with a yearly saving", () => {
    expect(insights.swaps[0]).toMatchObject({ from: "Heinz Beans", to: "Ocado Beans" })
    expect(insights.swaps[0].savingPerYearPence).toBeGreaterThan(500)
  })

  it("finds regulars and counts returns and waste", () => {
    expect(insights.regulars.map((r) => r.name)).toEqual(["Heinz Beans", "Wipes"])
    expect(insights.returns).toMatchObject({ count: 1, pence: 100 })
    expect(insights.waste).toEqual({ count: 1, pence: 100 })
  })

  it("counts a half-used pack in the bin as half a pack", () => {
    const half = buildInsights(orders, profiles, [{ product_name: "Wipes", quantity: 0.5 }], "2026-11-30")
    expect(half.waste).toEqual({ count: 1, pence: 50 })
  })
})

describe("planSpend", () => {
  it("splits food spend into the meal plan and the rest, leaving out non-food and orders with no plan", async () => {
    const { planSpend } = await import("@/lib/orders/insights")
    const profile = (name: string, category: string, ingredient_key: string | null) =>
      [name, { product_name: name, ingredient_key, category, pack_qty: null, pack_unit: null, brand: null, own_label: false }] as const
    const profiles = new Map([
      profile("Chicken", "meat & fish", "chicken breast"),
      profile("Crisps", "snacks & treats", null),
      profile("Bin bags", "household", null),
    ])
    const order = (date: string) => ({
      delivery_date: date,
      total_pence: null,
      final_total_pence: null,
      lines: [
        { product_name: "Chicken", quantity: 1, price_pence: 600 },
        { product_name: "Crisps", quantity: 2, price_pence: 400 },
        { product_name: "Bin bags", quantity: 1, price_pence: 300 },
      ],
      returns: [{ product_name: "Crisps", quantity: 1, unit_price_pence: 200 }],
    })
    const out = planSpend([order("2026-11-01"), order("2026-11-08")], profiles, new Map([["2026-11-01", new Set(["chicken breast"])]]))
    expect(out).toEqual({ orders: 1, foodPence: 800, planPence: 600, share: 0.75, otherCategories: [{ category: "snacks & treats", pence: 200 }] })
    expect(planSpend([order("2026-11-08")], profiles, new Map())).toBeNull()
  })
})

describe("spend trend", () => {
  // Same spend every week from 3 Aug, except no delivery in the week of 26 Oct
  // and a double one the week after: a gap from delivery days, not spending
  const orders: InsightOrder[] = []
  for (let d = Date.parse("2026-08-03T12:00:00Z"); d <= Date.parse("2026-11-23T12:00:00Z"); d += 7 * 86400000) {
    const date = new Date(d).toISOString().slice(0, 10)
    if (date === "2026-10-26") continue
    orders.push(order(date, [["Shop", 1, date === "2026-11-02" ? 2000 : 1000]]))
  }

  it("compares 8 weeks with 8 once there are 16 weeks, so one empty week doesn't swing it", () => {
    const insights = buildInsights(orders, new Map(), [], "2026-11-30")
    expect(insights.trendWeeks).toBe(8)
    expect(insights.trend).toBeCloseTo(0)
  })

  it("compares 4 with 4 when there's less history", () => {
    const insights = buildInsights(orders.filter((o) => o.delivery_date >= "2026-09-28"), new Map(), [], "2026-11-30")
    expect(insights.trendWeeks).toBe(4)
    expect(insights.trend).toBeCloseTo(5000 / 3000 - 1)
  })
})

describe("forPlan", () => {
  it("matches planned ingredients to bought products leniently, but not other vegetables", async () => {
    const { forPlan } = await import("@/lib/orders/insights")
    const plan = new Set(["red bell pepper", "chicken", "beef or pork mince", "onion", "potato"])
    expect(forPlan("bell pepper", plan)).toBe(true)
    expect(forPlan("chicken thigh", plan)).toBe(true)
    expect(forPlan("ground beef", plan)).toBe(true)
    expect(forPlan("onion", plan)).toBe(true)
    expect(forPlan("spring onion", plan)).toBe(false)
    expect(forPlan("sweet potato", plan)).toBe(false)
    expect(forPlan("milk", plan)).toBe(false)
    expect(forPlan("chicken stock", plan)).toBe(false)
  })
})
