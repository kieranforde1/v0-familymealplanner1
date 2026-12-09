import { describe, expect, it } from "vitest"
import { pantryChanges, type PlanItem } from "@/lib/ocado/plan"

const item = (over: Partial<PlanItem>): PlanItem =>
  ({
    ingredientKey: "rice",
    name: "rice",
    category: "cupboard",
    amount: "300 g",
    recipes: ["Curry"],
    inPantry: false,
    fromPantry: null,
    pantryItemId: null,
    unit: "g",
    skip: false,
    choice: { productId: "p", name: "Rice 500g", sku: null, url: null, packs: 1, costPence: 100, unitPrice: "", leftover: 200 },
    ...over,
  }) as PlanItem

describe("pantryChanges", () => {
  const items = [item({}), item({ ingredientKey: "flour", name: "flour", fromPantry: { qty: 100, unit: "g" }, pantryItemId: "f1", skip: true, choice: null })]

  it("adds long-life leftovers and takes off what the recipes use", () => {
    expect(pantryChanges(items, () => true).map((c) => [c.ingredientKey, c.delta])).toEqual([["rice", 200], ["flour", -100]])
  })

  it("only takes off what's used when deliveries already go into stock", () => {
    expect(pantryChanges(items, () => true, false).map((c) => [c.ingredientKey, c.delta])).toEqual([["flour", -100]])
  })
})
