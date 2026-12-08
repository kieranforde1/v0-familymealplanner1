import { describe, expect, it } from "vitest"
import { checkBasket, planNote } from "@/lib/ocado/quick-list"
import type { CatalogueProduct } from "@/lib/ocado/catalogue"

const product = (over: Partial<CatalogueProduct> & { id: string; name: string }): CatalogueProduct => ({
  pricePence: 100,
  packQty: null,
  packUnit: null,
  multibuy: null,
  ingredientKey: null,
  category: null,
  timesBought: 0,
  usualQuantity: null,
  lastBought: null,
  url: null,
  ...over,
})

const catalogue = [
  product({ id: "a", name: "Ocado Milk 4 Pints", pricePence: 165, packQty: 2272, packUnit: "ml" }),
  product({ id: "b", name: "Ocado Milk 2 Pints", pricePence: 125, packQty: 1136, packUnit: "ml" }),
  product({ id: "c", name: "Heinz Beans", pricePence: 150, packQty: 415, packUnit: "g" }),
  product({ id: "d", name: "Ocado Beans", pricePence: 55, packQty: 400, packUnit: "g" }),
  product({ id: "e", name: "Pom-Bears", pricePence: 200, packQty: 6, packUnit: "each" }),
  product({ id: "f", name: "Hula Hoops", pricePence: 180, packQty: 6, packUnit: "each" }),
]

describe("planNote", () => {
  it("picks the best value for the amount, and flags what needs a search or a choice", () => {
    const items = planNote(
      [
        { line: "milk x2", name: "milk", category: "dairy", quantity: { qty: 4544, unit: "ml" }, note: null, matches: [0, 1], question: null },
        { line: "saffron", name: "saffron", category: "cupboard", quantity: null, note: null, matches: [], question: null },
        { line: "snacks for Nora", name: "kids' snacks", category: "cupboard", quantity: null, note: null, matches: [4, 5], question: "Which snacks?" },
      ],
      catalogue,
    )
    expect(items[0]).toMatchObject({ status: "ok", choice: { productId: "a", packs: 2, costPence: 330 } })
    expect(items[1].status).toBe("search")
    expect(items[2].status).toBe("choose")
    expect(items[2].options.map((o) => o.productId).sort()).toEqual(["e", "f"])
  })
})

describe("checkBasket", () => {
  it("suggests a cheaper swap for the same amount", () => {
    const check = checkBasket(
      [
        { name: "Heinz Beans", quantity: 4, price_pence: 600, same: 2, pack: null, category: "cupboard", alternatives: [3] },
        { name: "Ocado Milk 4 Pints", quantity: 1, price_pence: 165, same: 0, pack: null, category: "dairy", alternatives: [1] },
        { name: "Something new", quantity: 1, price_pence: 300, same: null, pack: null, category: "other", alternatives: [] },
      ],
      catalogue,
    )
    expect(check.totalPence).toBe(1065)
    expect(check.suggestions).toHaveLength(1)
    expect(check.suggestions[0]).toMatchObject({ name: "Heinz Beans", kind: "cheaper", swap: { productId: "d", packs: 5 } })
    expect(check.suggestions[0].savingPence).toBe(600 - 275)
    expect(check.unchecked).toEqual(["Something new"])
  })
})
