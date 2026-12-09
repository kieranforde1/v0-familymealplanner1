import { describe, expect, it } from "vitest"
import { convertQuantity, formatQuantity, parseQuantity } from "../lib/utils/quantity"

describe("parseQuantity", () => {
  const cases: Array<[string, ReturnType<typeof parseQuantity>]> = [
    ["400 g", { qty: 400, unit: "g" }],
    ["500g", { qty: 500, unit: "g" }],
    ["1kg", { qty: 1000, unit: "g" }],
    ["1.5 l", { qty: 1500, unit: "ml" }],
    ["2 litres", { qty: 2000, unit: "ml" }],
    ["30 ml", { qty: 30, unit: "ml" }],
    ["1 tbsp", { qty: 15, unit: "ml", approx: true }],
    ["2 tablespoons", { qty: 30, unit: "ml", approx: true }],
    ["0.5 tsp", { qty: 2.5, unit: "ml", approx: true }],
    ["½ tsp", { qty: 2.5, unit: "ml", approx: true }],
    ["1½ tsp", { qty: 7.5, unit: "ml", approx: true }],
    ["2 1/2 tsp", { qty: 12.5, unit: "ml", approx: true }],
    ["2", { qty: 2, unit: "each", countUnit: "each" }],
    ["2 each", { qty: 2, unit: "each", countUnit: "each" }],
    ["1 large, sliced", { qty: 1, unit: "each", countUnit: "each" }],
    ["3, crushed", { qty: 3, unit: "each", countUnit: "each" }],
    ["2 cloves", { qty: 2, unit: "each", countUnit: "clove" }],
    ["1 thumb-size piece", { qty: 1, unit: "each", countUnit: "piece" }],
    ["2 x 400g tins", { qty: 800, unit: "g" }],
    ["4 x 125 g", { qty: 500, unit: "g" }],
    ["2 (320g)", { qty: 320, unit: "g" }],
    ["1 large bulb (320g)", { qty: 320, unit: "g" }],
    ["½ a bunch (15g)", { qty: 15, unit: "g" }],
    ["1 carton (400 g)", { qty: 400, unit: "g" }],
    ["425 g tin", { qty: 425, unit: "g" }],
    ["50-70g", { qty: 70, unit: "g" }],
    ["75 ml + 2 tbsp", { qty: 105, unit: "ml", approx: true }],
    ["1 bunch", { qty: 1, unit: "each", countUnit: "bunch" }],
    ["2 sachets", { qty: 2, unit: "each", countUnit: "sachet" }],
    ["1 pinch", { qty: 0.5, unit: "g", approx: true }],
    ["40 g, grated", { qty: 40, unit: "g" }],
  ]
  for (const [text, expected] of cases) {
    it(`parses "${text}"`, () => expect(parseQuantity(text)).toEqual(expected))
  }

  for (const text of ["to taste", "to serve", "to serve 4", "as needed", "optional", "splash", "for frying", "to garnish", "a few", "", "small handful, chopped"]) {
    it(`treats "${text}" as no quantity`, () => expect(parseQuantity(text)).toBeNull())
  }
})

describe("convertQuantity", () => {
  it("converts onions counted to grams", () => {
    expect(convertQuantity({ qty: 2, unit: "each", countUnit: "each" }, "g", "onion")).toEqual({ qty: 300, unit: "g", approx: true })
  })
  it("converts garlic cloves to bulbs", () => {
    expect(convertQuantity({ qty: 5, unit: "each", countUnit: "clove" }, "each", "garlic")?.qty).toBeCloseTo(0.5)
  })
  it("converts tins to grams for any ingredient", () => {
    expect(convertQuantity({ qty: 2, unit: "each", countUnit: "tin" }, "g", "black beans")?.qty).toBe(800)
  })
  it("refuses an unknown item weight", () => {
    expect(convertQuantity({ qty: 2, unit: "each" }, "g", "mystery thing")).toBeNull()
  })
})

describe("formatQuantity", () => {
  it("formats", () => {
    expect(formatQuantity({ qty: 1500, unit: "g" })).toBe("1.5 kg")
    expect(formatQuantity({ qty: 45, unit: "ml" })).toBe("45 ml")
    expect(formatQuantity({ qty: 3, unit: "each", countUnit: "clove" })).toBe("3 cloves")
    expect(formatQuantity({ qty: 2, unit: "each", countUnit: "bunch" })).toBe("2 bunches")
    expect(formatQuantity({ qty: 2, unit: "each", countUnit: "each" })).toBe("2")
  })
})

describe("parseQuantity on amounts from the family's recipes", () => {
  const cases: Array<[string, ReturnType<typeof parseQuantity>]> = [
    ["5 cm piece", { qty: 1, unit: "each", countUnit: "piece", approx: true }],
    ["3 cm knob", { qty: 1, unit: "each", countUnit: "knob", approx: true }],
    ["2.5 cm piece", { qty: 1, unit: "each", countUnit: "piece", approx: true }],
    ["1⅓ heaped tbsp", { qty: 19.995, unit: "ml", approx: true }],
    ["1–2", { qty: 2, unit: "each", countUnit: "each" }],
    ["4-5 drops", { qty: 0.25, unit: "ml", approx: true }],
    ["1 large bulb (320g)", { qty: 320, unit: "g" }],
    ["1 thumb-size piece", { qty: 1, unit: "each", countUnit: "piece" }],
    ["3 large, sliced", { qty: 3, unit: "each", countUnit: "each" }],
  ]
  for (const [amount, expected] of cases) it(`reads "${amount}"`, () => expect(parseQuantity(amount)).toEqual(expected))
})
