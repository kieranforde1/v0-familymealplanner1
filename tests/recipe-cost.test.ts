import { describe, expect, it } from "vitest"
import { recipeCost, unitPriceFor } from "@/lib/ocado/recipe-cost"
import type { LinkedProduct } from "@/lib/ocado/plan"

function product(over: Partial<LinkedProduct>): LinkedProduct {
  return {
    id: "p", sku: null, name: "x", url: null, pack_qty: 500, pack_unit: "g", price_pence: 200,
    multibuy_count: null, multibuy_price_pence: null, available: true, link_id: "l", status: "allowed", ...over,
  }
}

describe("recipeCost", () => {
  it("costs ingredients pro rata and divides by servings", () => {
    const products = new Map([["rice", [product({ pack_qty: 1000, price_pence: 200 })]]])
    const cost = recipeCost(
      { name: "R", servings: 2, ingredients: [{ item: "rice", amount: "300g", category: "cupboard" }, { item: "saffron", amount: "1 pinch", category: "cupboard" }] },
      products,
    )
    expect(cost.totalPence).toBe(60)
    expect(cost.perPortionPence).toBe(30)
    expect(cost.priced).toBe(1)
    expect(cost.ingredients).toBe(2)
  })

  it("uses the preferred product and ignores blocked ones", () => {
    const list = [
      product({ id: "a", pack_qty: 1000, price_pence: 100, status: "blocked" }),
      product({ id: "b", pack_qty: 1000, price_pence: 300, status: "preferred" }),
      product({ id: "c", pack_qty: 1000, price_pence: 200 }),
    ]
    expect(unitPriceFor("rice", "g", list)).toBeCloseTo(0.3)
  })
})
