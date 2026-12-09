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

describe("parsePackSize on full product names", () => {
  const names: Array<[string, ReturnType<typeof parsePackSize>]> = [
    ["Ocado 1 Beef Rump Steak 255g", { qty: 255, unit: "g" }],
    ["Mowi 4 Scottish Salmon Fillets 460g", { qty: 460, unit: "g" }],
    ["Ocado British Honey Roast Ham 10 Slices 280g", { qty: 280, unit: "g" }],
    ["Ocado British Semi Skimmed Milk 4 Pints 2.272L", { qty: 2272, unit: "ml" }],
    ["Sure Men 72hr Nonstop Antiperspirant Deodorant Roll On Quantum Dry 50ml", { qty: 50, unit: "ml" }],
    ["Ocado British Chicken Thigh Fillets Boneless 0.4kg - 0.7kg", { qty: 400, unit: "g" }],
    ["Knorr 8 x 10g Chicken Stock Cubes 8 x 10g", { qty: 80, unit: "g" }],
    ["Walkers Classic Variety Multipack Crisps 6x25g 6 per pack", { qty: 150, unit: "g" }],
    ["Ella's Kitchen The Red One Smoothie Pouch Multipack 6+ Months 5 x 90g", { qty: 450, unit: "g" }],
    ["Heinz Tomato Ketchup 50% Less Sugar & Salt 665g", { qty: 665, unit: "g" }],
    ["Ocado Roast in the Bag Pork, Sage & Onion Stuffed Whole Chicken 1.5 kg", { qty: 1500, unit: "g" }],
    ["Trivento Reserve Malbec 75cl", { qty: 750, unit: "ml" }],
    ["Ocado Garlic 4 per pack", { qty: 4, unit: "each" }],
    ["itsu ramen noodles serves 4 250g", { qty: 250, unit: "g" }],
    ["Ocado Cucumber", null],
    ["Always Sanitary Towels Ultra Normal (Size 1) 13 per pack", { qty: 13, unit: "each" }],
    ["Galpharm Ibuprofen 200mg Coated Tablets 16 per pack", { qty: 16, unit: "each" }],
    ["Regina Absorb Kitchen Towel 150 Supersized Sheets 2 Roll 2 per pack", { qty: 2, unit: "each" }],
    ["Warburtons 6 Original Crumpets 6 per pack", { qty: 6, unit: "each" }],
  ]
  for (const [name, expected] of names) it(`reads "${name}"`, () => expect(parsePackSize(name)).toEqual(expected))
})
