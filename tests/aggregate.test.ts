import { describe, expect, it } from "vitest"
import { aggregateNeeds } from "../lib/shopping/aggregate"

const recipe = (name: string, ingredients: [string, string, string?][], servings = 4) => ({
  name,
  servings,
  ingredients: ingredients.map(([item, amount, category]) => ({ item, amount, category: category ?? "cupboard" })),
})

describe("aggregateNeeds", () => {
  it("adds the same ingredient across recipes", () => {
    const needs = aggregateNeeds([
      recipe("Chilli", [["beef mince", "500 g", "meat"]]),
      recipe("Bolognese", [["minced beef", "400g", "meat"]]),
    ])
    expect(needs).toHaveLength(1)
    expect(needs[0].quantity).toEqual({ qty: 900, unit: "g" })
    expect(needs[0].recipes).toEqual(["Chilli", "Bolognese"])
    expect(needs[0].display).toBe("900 g")
  })

  it("keeps unquantified amounts as extras", () => {
    const needs = aggregateNeeds([recipe("A", [["olive oil", "2 tbsp"]]), recipe("B", [["olive oil", "to taste"]])])
    expect(needs[0].quantity).toEqual({ qty: 30, unit: "ml", approx: true })
    expect(needs[0].display).toBe("≈ 30 ml + to taste")
  })

  it("converts counts to grams when mixed with grams", () => {
    const needs = aggregateNeeds([
      recipe("A", [["onion", "2", "fruit & veg"]]),
      recipe("B", [["onions", "200 g", "fruit & veg"]]),
    ])
    expect(needs[0].quantity?.unit).toBe("g")
    expect(needs[0].quantity?.qty).toBe(500)
  })

  it("takes the count unit from the name", () => {
    const needs = aggregateNeeds([recipe("A", [["garlic cloves", "3, crushed", "fruit & veg"]]), recipe("B", [["garlic", "2 cloves"]])])
    expect(needs).toHaveLength(1)
    expect(needs[0].quantity).toEqual({ qty: 5, unit: "each", countUnit: "clove" })
  })

  it("scales by portions", () => {
    const needs = aggregateNeeds([recipe("A", [["rice", "300 g"]], 4)], [], { A: 6 })
    expect(needs[0].quantity?.qty).toBe(450)
  })

  it("flags pantry items", () => {
    const needs = aggregateNeeds([recipe("A", [["salt", "to taste"], ["rice", "300 g"]])], ["Salt"])
    expect(needs.find((n) => n.key === "salt")?.inPantry).toBe(true)
    expect(needs.find((n) => n.key === "rice")?.inPantry).toBe(false)
  })
})

describe("ingredientKey", () => {
  it("keeps dried spices apart from fresh", async () => {
    const { ingredientKey } = await import("../lib/shopping/aggregate")
    expect(ingredientKey("ground ginger")).toBe("ground ginger")
    expect(ingredientKey("ginger powder")).toBe("ground ginger")
    expect(ingredientKey("ginger")).toBe("ginger")
    expect(ingredientKey("ground coriander")).toBe("ground cilantro")
    expect(ingredientKey("coriander powder")).toBe("ground cilantro")
    expect(ingredientKey("fresh coriander")).toBe("cilantro")
    expect(ingredientKey("dried oregano")).toBe("dried oregano")
    expect(ingredientKey("ground cumin")).toBe("cumin")
    expect(ingredientKey("beef mince")).toBe("ground beef")
    expect(ingredientKey("chicken breast, boneless")).toBe("chicken breast")
  })

  it("makes whole singular words, not stems", async () => {
    const { ingredientKey } = await import("../lib/shopping/aggregate")
    const cases: Record<string, string> = {
      noodles: "noodle",
      "egg noodles": "egg noodle",
      chives: "chive",
      cloves: "clove",
      asparagus: "asparagus",
      "sea bass": "sea bass",
      "water for jus": "water for jus",
      "Cumberland sausages": "cumberland sausage",
      "chilli flakes": "chilli flake",
      "pitted black olives": "pitted black olive",
      chapattis: "chapatti",
      radishes: "radish",
      "kaffir lime leaves": "kaffir lime leaf",
    }
    for (const [name, key] of Object.entries(cases)) expect(ingredientKey(name), name).toBe(key)
  })

  it("merges variants seen in the family's recipes", async () => {
    const { ingredientKey } = await import("../lib/shopping/aggregate")
    const same = [
      ["beef stock cube", "beef stock cubes"],
      ["cashews", "cashew nuts"],
      ["rocket", "rocket leaves", "wild rocket"],
      ["diced chorizo", "chorizo sausage", "smoked chorizo sausage"],
      ["kidney beans", "red kidney beans", "kidney beans (canned)"],
      ["fresh basil", "basil leaves (fresh or dried)", "sweet basil leaves"],
      ["thyme", "thyme sprigs"],
      ["courgettes", "zucchini / courgette"],
      ["chopped tomatoes", "canned chopped tomatoes"],
      ["lemongrass", "lemongrass stalks"],
      ["iceberg lettuce", "lettuce leaves"],
    ]
    for (const group of same) expect(new Set(group.map(ingredientKey)).size, group.join(", ")).toBe(1)
  })
})

describe("ingredient merging", () => {
  it("merges common variants", async () => {
    const { ingredientKey } = await import("../lib/shopping/aggregate")
    const same = (a: string, b: string) => expect(ingredientKey(a)).toBe(ingredientKey(b))
    same("turmeric", "turmeric powder")
    same("turmeric", "ground turmeric")
    same("crème fraîche", "creme fraiche")
    same("tomato purée", "tomato paste")
    same("spring onions", "green onion")
    same("red chillies", "red chilli")
    same("free-range chicken breasts", "chicken breast")
    same("lean beef mince", "beef mince")
    same("fresh root ginger", "ginger")
    same("mature cheddar", "cheddar cheese")
    same("greek yoghurt", "nonfat greek yogurt")
    same("coriander leaves", "fresh coriander")
    same("chilli powder", "chili powder")
    same("medium egg noodles", "egg noodles")
    expect(ingredientKey("peppers")).not.toBe(ingredientKey("black pepper"))
    expect(ingredientKey("ground ginger")).not.toBe(ingredientKey("ginger"))
  })
})

describe("pantry quantities", () => {
  it("buys only the shortfall", () => {
    const needs = aggregateNeeds([recipe("A", [["olive oil", "100 ml"]])], [{ id: "p1", item: "olive oil", qty: 40, unit: "ml" }])
    expect(needs[0].quantity?.qty).toBe(60)
    expect(needs[0].fromPantry?.qty).toBe(40)
    expect(needs[0].inPantry).toBe(false)
    expect(needs[0].pantryItemId).toBe("p1")
    expect(needs[0].display).toBe("60 ml (40 ml from pantry)")
  })
  it("covers it fully from the pantry", () => {
    const needs = aggregateNeeds([recipe("A", [["soy sauce", "2 tbsp"]])], [{ item: "soy sauce", qty: 470, unit: "ml" }])
    expect(needs[0].inPantry).toBe(true)
    expect(needs[0].quantity).toBeNull()
    expect(needs[0].fromPantry?.qty).toBe(30)
  })
  it("treats a pantry item without amount as enough", () => {
    const needs = aggregateNeeds([recipe("A", [["salt", "1 tsp"]])], [{ item: "salt" }])
    expect(needs[0].inPantry).toBe(true)
    expect(needs[0].quantity?.qty).toBe(5)
  })
})

describe("pantryItemMatchesIngredient", () => {
  it("matches what the pantry really covers", async () => {
    const { pantryItemMatchesIngredient: m } = await import("../lib/utils/ingredient-matcher")
    expect(m("chicken stock cubes", "chicken stock")).toBe(true)
    expect(m("tex-mex / chilli powder", "chilli powder")).toBe(true)
    expect(m("honey or sugar", "honey")).toBe(true)
    expect(m("chicken or vegetable stock", "vegetable stock")).toBe(true)
    expect(m("garlic cloves", "garlic, minced")).toBe(true)
  })

  it("doesn't let one thing stand in for another", async () => {
    const { pantryItemMatchesIngredient: m } = await import("../lib/utils/ingredient-matcher")
    expect(m("frozen peas", "pear")).toBe(false)
    expect(m("ground coriander", "fresh coriander")).toBe(false)
    expect(m("ground ginger", "fresh root ginger")).toBe(false)
    expect(m("fresh ginger", "ground ginger")).toBe(false)
    expect(m("chicken or vegetable stock", "chicken")).toBe(false)
    expect(m("rice", "rice vinegar")).toBe(false)
  })
})
