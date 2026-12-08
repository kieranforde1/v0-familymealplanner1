import { describe, expect, it } from "vitest"
import { parsePackSize } from "../lib/ocado/pack-size"

describe("parsePackSize", () => {
  const cases: Array<[string, ReturnType<typeof parsePackSize>]> = [
    ["500ml", { qty: 500, unit: "ml" }],
    ["1L", { qty: 1000, unit: "ml" }],
    ["1.5 kg", { qty: 1500, unit: "g" }],
    ["4 x 400g", { qty: 1600, unit: "g" }],
    ["6x25g", { qty: 150, unit: "g" }],
    ["Typically: 150g", { qty: 150, unit: "g" }],
    ["6 per pack", { qty: 6, unit: "each" }],
    ["12", { qty: 12, unit: "each" }],
    ["Each", { qty: 1, unit: "each" }],
    ["75cl", { qty: 750, unit: "ml" }],
  ]
  for (const [text, expected] of cases) it(`parses "${text}"`, () => expect(parsePackSize(text)).toEqual(expected))
})
