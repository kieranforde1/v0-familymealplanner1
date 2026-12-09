import { describe, expect, it } from "vitest"
import { defrostFor, freezerAttention, freezerEatBy, freezerSuggestions, needsDefrost, stockFor, stockStorage } from "@/lib/orders/freezer"
import type { StockItem } from "@/lib/orders/stock"

const item = (over: Partial<StockItem>): StockItem => ({
  id: Math.random().toString(),
  product_name: "x",
  ingredient_key: null,
  quantity: 1,
  arrived_on: "2026-09-01",
  use_by: null,
  storage: "fridge",
  frozen: false,
  frozen_on: null,
  recipe_id: null,
  status: "in_stock",
  category: null,
  pack_qty: null,
  pack_unit: null,
  ...over,
})

describe("freezer dates", () => {
  it("home-frozen food is good for 3 months, bought frozen with no date 6", () => {
    expect(freezerEatBy(item({ frozen: true, frozen_on: "2026-09-01" }))).toBe("2026-11-30")
    expect(freezerEatBy(item({ storage: "freezer", arrived_on: "2026-09-01" }))).toBe("2027-02-28")
    expect(freezerEatBy(item({ storage: "freezer", use_by: "2027-06-01" }))).toBe("2027-06-01")
  })

  it("flags freezer food within two weeks of its date, with months in", () => {
    const meal = item({ recipe_id: "r1", storage: "freezer", frozen: true, frozen_on: "2026-09-01", use_by: "2026-11-30" })
    expect(freezerAttention(meal, "2026-11-01")).toBeNull()
    expect(freezerAttention(meal, "2026-11-20")).toEqual({ eatBy: "2026-11-30", monthsIn: 2 })
    expect(freezerAttention(item({ use_by: "2026-09-02" }), "2026-09-02")).toBeNull()
  })
})

describe("defrosting", () => {
  it("meat, fish and cooked meals need defrosting; frozen veg doesn't", () => {
    expect(needsDefrost(item({ storage: "freezer", category: "meat & fish" }))).toBe(true)
    expect(needsDefrost(item({ storage: "freezer", recipe_id: "r1" }))).toBe(true)
    expect(needsDefrost(item({ storage: "freezer", category: "frozen", ingredient_key: "peas" }))).toBe(false)
    // Added by hand: no profile, so the name decides
    expect(needsDefrost(item({ frozen: true, ingredient_key: "chicken thighs" }))).toBe(true)
    expect(needsDefrost(item({ category: "meat & fish" }))).toBe(false)
  })

  it("lists frozen meat a recipe uses, unless there's fresh in the fridge", () => {
    const frozenChicken = item({ storage: "freezer", category: "meat & fish", ingredient_key: "chicken thighs" })
    const ingredients = [{ item: "Chicken thighs" }, { item: "rice" }]
    expect(defrostFor(ingredients, [frozenChicken]).map((s) => s.ingredient_key)).toEqual(["chicken thighs"])
    const freshChicken = item({ storage: "fridge", ingredient_key: "chicken thighs" })
    expect(defrostFor(ingredients, [frozenChicken, freshChicken])).toEqual([])
  })
})

describe("freezerSuggestions", () => {
  it("suggests recipes for the longest-frozen ingredients first, leaving out planned ones", () => {
    const stock = [
      item({ storage: "freezer", ingredient_key: "salmon", arrived_on: "2026-10-01" }),
      item({ frozen: true, frozen_on: "2026-08-01", ingredient_key: "beef mince" }),
      item({ recipe_id: "meal", storage: "freezer", frozen: true, ingredient_key: null }),
    ]
    const recipes = [
      { id: "a", ingredients: [{ item: "salmon fillets" }, { item: "salmon" }] },
      { id: "b", ingredients: [{ item: "ground beef" }] },
      { id: "c", ingredients: [{ item: "beef mince" }] },
      { id: "d", ingredients: [{ item: "tofu" }] },
    ]
    const out = freezerSuggestions(stock, recipes, new Set(["c"]))
    expect(out.map((s) => s.recipe.id)).toEqual(["b", "a"])
    expect(out[0].uses).toEqual(["ground beef"])
  })
})

describe("stockStorage", () => {
  it("lets the receipt decide frozen or not, and the profile the rest", () => {
    expect(stockStorage("freezer", "fridge")).toBe("freezer")
    expect(stockStorage("fridge", "freezer")).toBe("fridge")
    expect(stockStorage("cupboard", "fruit bowl")).toBe("fruit bowl")
    expect(stockStorage(null, "freezer")).toBe("freezer")
  })
})

describe("stockFor", () => {
  it("takes exact matches first, then near ones, soonest first", () => {
    const stock = [
      { ingredient_key: "chicken thigh", quantity: 2, use_by: "2026-12-11" },
      { ingredient_key: "chicken", quantity: 1, use_by: "2026-12-12" },
      { ingredient_key: "chicken breast", quantity: 1, use_by: "2026-12-10" },
      { ingredient_key: "chicken stock", quantity: 1, use_by: null },
      { ingredient_key: "bell pepper", quantity: 2, use_by: "2026-12-11" },
      { ingredient_key: "spring onion", quantity: 1, use_by: "2026-12-07" },
    ]
    expect(stockFor("chicken", stock).map((s) => s.ingredient_key)).toEqual(["chicken", "chicken breast", "chicken thigh"])
    expect(stockFor("red bell pepper", stock).map((s) => s.ingredient_key)).toEqual(["bell pepper"])
    expect(stockFor("onion", stock)).toEqual([])
  })
})
