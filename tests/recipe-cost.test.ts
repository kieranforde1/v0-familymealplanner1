import { describe, expect, it } from "vitest"
import { recipeCost, unitPriceFor, withOrderHistory } from "@/lib/ocado/recipe-cost"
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

  it("costs cloves against a pack of bulbs as cloves", () => {
    const products = new Map([["garlic", [product({ pack_qty: 4, pack_unit: "each", price_pence: 88 })]]])
    const cost = recipeCost({ name: "R", servings: 1, ingredients: [{ item: "garlic cloves", amount: "3", category: "fruit & veg" }] }, products)
    // 3 cloves of 5 g out of 4 bulbs of 50 g
    expect(cost.totalPence).toBe(Math.round((88 * 15) / 200))
  })
})

describe("withOrderHistory", () => {
  const bought = (over: object) => ({ id: "h:Rice 1kg", name: "Rice 1kg", pricePence: 200, packQty: 1000, packUnit: "g", multibuy: null, ingredientKey: "rice", category: null, timesBought: 3, usualQuantity: 1, lastBought: "2026-12-05", url: null, ...over })

  it("prices ingredients from past orders when nothing is saved", () => {
    const products = withOrderHistory(new Map(), [bought({})] as any)
    expect(unitPriceFor("rice", "g", products.get("rice")!)).toBeCloseTo(0.2)
  })

  it("keeps saved products over past orders, and skips unknown packs", () => {
    const saved = new Map([["rice", [product({ pack_qty: 1000, price_pence: 300 })]]])
    const products = withOrderHistory(saved, [bought({}), bought({ id: "h:Pasta", ingredientKey: "pasta", packQty: null })] as any)
    expect(products.get("rice")).toHaveLength(1)
    expect(products.get("rice")![0].price_pence).toBe(300)
    expect(products.has("pasta")).toBe(false)
  })
})

describe("recipe cost on real-world gaps", () => {
  const p = (over: Partial<LinkedProduct>): LinkedProduct => ({
    id: "p", sku: null, name: "x", url: null, pack_qty: 400, pack_unit: "g", price_pence: 300,
    multibuy_count: null, multibuy_price_pence: null, available: true, link_id: "l", status: "allowed", ...over,
  })

  it("prices a kind of something from the general product", () => {
    const products = new Map([
      ["sausage", [p({ pack_qty: 390, price_pence: 390 })]],
      ["bell pepper", [p({ pack_qty: 3, pack_unit: "each", price_pence: 240 })]],
    ])
    const cost = recipeCost(
      { name: "R", servings: 1, ingredients: [
        { item: "Cumberland sausages", amount: "6", category: "meat" },
        { item: "red peppers", amount: "3", category: "fruit & veg" },
      ] },
      products,
    )
    expect(cost.priced).toBe(2)
    expect(cost.totalPence).toBe(390 + 240)
    expect(cost.mainPriced).toBe(true)
  })

  it("says when the meat or fish has no price", () => {
    const products = new Map([["onion", [p({ pack_qty: 3, pack_unit: "each", price_pence: 100 })]]])
    const cost = recipeCost(
      { name: "R", servings: 4, ingredients: [
        { item: "smoked haddock", amount: "500g", category: "meat" },
        { item: "onion", amount: "1", category: "fruit & veg" },
      ] },
      products,
    )
    expect(cost.priced).toBe(1)
    expect(cost.mainPriced).toBe(false)
  })

  it("counts frozen fish as the main ingredient too", () => {
    const cost = recipeCost(
      { name: "R", servings: 4, ingredients: [{ item: "white fish fillets", amount: "4", category: "freezer" }] },
      new Map(),
    )
    expect(cost.mainPriced).toBe(false)
  })
})
