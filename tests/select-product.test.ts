import { describe, expect, it } from "vitest"
import { selectProduct, type Candidate } from "../lib/ocado/select-product"

const c = (id: string, pricePence: number, packQty: number, packUnit: Candidate["packUnit"] = "ml", extra: Partial<Candidate> = {}): Candidate => ({
  id,
  name: id,
  pricePence,
  packQty,
  packUnit,
  ...extra,
})

describe("selectProduct", () => {
  it("olive oil: picks 500ml, not the 3L that's cheaper per litre", () => {
    const s = selectProduct({
      ingredientKey: "olive oil",
      category: "cupboard",
      quantity: { qty: 30, unit: "ml" },
      candidates: [c("250ml", 300, 250), c("500ml", 450, 500), c("1L", 800, 1000), c("3L", 2000, 3000)],
    })
    expect(s.baselinePence).toBe(300)
    expect(s.choice?.candidate.id).toBe("500ml")
    expect(s.options.find((o) => o.candidate.id === "3L")?.excludedBecause).toMatch(/more than £5.25/)
    expect(s.reason).toMatch(/3L is cheaper per litre/)
  })

  it("soy sauce: the bigger bottle is within the limit", () => {
    const s = selectProduct({
      ingredientKey: "soy sauce",
      category: "cupboard",
      quantity: { qty: 30, unit: "ml" },
      candidates: [c("150ml", 120, 150), c("500ml", 250, 500)],
    })
    expect(s.choice?.candidate.id).toBe("500ml")
  })

  it("fresh spinach: the overbuy cap stops a big bag", () => {
    const s = selectProduct({
      ingredientKey: "spinach",
      category: "fruit & veg",
      quantity: { qty: 80, unit: "g" },
      candidates: [c("100g", 100, 100, "g"), c("250g", 140, 250, "g")],
    })
    // 250g costs 40p more (inside the 50p headroom) but is 3x what's needed
    expect(s.choice?.candidate.id).toBe("100g")
    expect(s.options.find((o) => o.candidate.id === "250g")?.excludedBecause).toMatch(/doesn't keep/)
  })

  it("buys several packs when one isn't enough", () => {
    const s = selectProduct({
      ingredientKey: "chopped tomatoes",
      category: "cupboard",
      quantity: { qty: 1200, unit: "g" },
      candidates: [c("tin", 50, 400, "g"), c("4pack", 180, 1600, "g")],
    })
    // 3 tins = £1.50; 4-pack = £1.80 and cheaper per gram
    expect(s.choice?.candidate.id).toBe("4pack")
    expect(s.options.find((o) => o.candidate.id === "tin")?.packs).toBe(3)
  })

  it("uses multibuy prices", () => {
    const s = selectProduct({
      ingredientKey: "chickpeas",
      category: "cupboard",
      quantity: { qty: 1200, unit: "g" },
      candidates: [c("tin", 70, 400, "g", { multibuy: { count: 3, pricePence: 150 } })],
    })
    expect(s.choice?.costPence).toBe(150)
  })

  it("converts counted onions to a 1kg bag", () => {
    const s = selectProduct({
      ingredientKey: "onion",
      category: "fruit & veg",
      quantity: { qty: 3, unit: "each", countUnit: "each" },
      candidates: [c("loose", 25, 1, "each"), c("1kg", 95, 1000, "g")],
    })
    // 3 loose = 75p vs bag 95p (within 50p), bag is 2.2x the 450g needed (cap is 2x) → loose
    expect(s.choice?.candidate.id).toBe("loose")
  })

  it("respects a preferred product", () => {
    const s = selectProduct({
      ingredientKey: "eggs",
      category: "dairy",
      quantity: { qty: 6, unit: "each" },
      candidates: [c("cheap", 150, 6, "each"), c("free range", 250, 6, "each", { preferred: true })],
    })
    expect(s.choice?.candidate.id).toBe("free range")
  })

  it("skips unavailable products", () => {
    const s = selectProduct({
      ingredientKey: "rice",
      category: "cupboard",
      quantity: { qty: 300, unit: "g" },
      candidates: [c("1kg", 100, 1000, "g", { available: false }), c("500g", 90, 500, "g")],
    })
    expect(s.choice?.candidate.id).toBe("500g")
  })

  it("buys one pack when no amount is given", () => {
    const s = selectProduct({
      ingredientKey: "salt",
      category: "cupboard",
      quantity: null,
      candidates: [c("small", 60, 350, "g"), c("big", 120, 1500, "g")],
    })
    expect(s.choice?.candidate.id).toBe("big")
    expect(s.choice?.packs).toBe(1)
  })

  it("returns no choice with no candidates", () => {
    const s = selectProduct({ ingredientKey: "x", category: "cupboard", quantity: { qty: 1, unit: "g" }, candidates: [] })
    expect(s.choice).toBeNull()
  })
})

describe("usage-aware headroom", () => {
  const oil = [c("250ml", 300, 250), c("500ml", 450, 500), c("1L", 800, 1000), c("3L", 2000, 3000)]
  it("weekly use makes the 1L bottle eligible", () => {
    // 60ml a week for 8 weeks = 480ml; at the 250ml bottle's rate (£12/l) that's £5.76 of headroom: 1L (£8) fits, 3L (£20) doesn't
    const s = selectProduct({ ingredientKey: "olive oil", category: "cupboard", quantity: { qty: 30, unit: "ml" }, candidates: oil, weeklyUse: 60 })
    expect(s.choice?.candidate.id).toBe("1L")
    expect(s.reason).toMatch(/You use about 60 ml a week/)
  })
  it("rare use doesn't change the choice", () => {
    const s = selectProduct({ ingredientKey: "olive oil", category: "cupboard", quantity: { qty: 30, unit: "ml" }, candidates: oil, weeklyUse: 2 })
    expect(s.choice?.candidate.id).toBe("500ml")
  })
  it("doesn't apply to fresh food by default", () => {
    const s = selectProduct({
      ingredientKey: "spinach",
      category: "fruit & veg",
      quantity: { qty: 80, unit: "g" },
      candidates: [c("100g", 100, 100, "g"), c("250g", 140, 250, "g")],
      weeklyUse: 200,
    })
    expect(s.choice?.candidate.id).toBe("100g")
  })
})
