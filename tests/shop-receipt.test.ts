import { describe, expect, it } from "vitest"
import { cleanShopReceipt, receiptSum, validateShopReceipt } from "@/lib/orders/shop-receipt"
import { MAX_STRIPS, planStrips } from "@/lib/orders/receipt-image"

const TODAY = "2026-12-09"

describe("cleanShopReceipt", () => {
  const raw = {
    store: " Tesco ",
    date: "2026-12-08",
    total_pence: 640,
    savings_pence: 50,
    lines: [
      { name: "Tesco Semi Skimmed Milk 4 Pints", quantity: 1, price_pence: 165, storage: "fridge" },
      { name: "Bananas  Loose", quantity: 1, price_pence: 75, storage: "cupboard" },
      { name: "tesco semi skimmed milk 4 pints", quantity: 1, price_pence: 165, storage: "fridge" },
      { name: "Frozen Peas 1kg", quantity: 2, price_pence: 285, storage: "freezer" },
      { name: "", quantity: 1, price_pence: 100, storage: null },
      { name: "Mystery", quantity: 1, price_pence: null, storage: null },
    ],
  }

  it("tidies names, merges repeated scans and keeps storage", () => {
    const r = cleanShopReceipt(raw, TODAY)
    expect(r.store).toBe("Tesco")
    expect(r.date).toBe("2026-12-08")
    expect(r.lines).toEqual([
      { name: "Tesco Semi Skimmed Milk 4 Pints", quantity: 2, pricePence: 330, storage: "fridge" },
      { name: "Bananas Loose", quantity: 1, pricePence: 75, storage: "cupboard" },
      { name: "Frozen Peas 1kg", quantity: 2, pricePence: 285, storage: "freezer" },
    ])
    expect(receiptSum(r)).toBe(640)
    expect(r.warnings).toEqual([])
  })

  it("warns when the lines don't add up to the total", () => {
    const r = cleanShopReceipt({ ...raw, total_pence: 900 }, TODAY)
    expect(r.warnings.join(" ")).toMatch(/less than the receipt's total \(by £2\.60\)/)
  })

  it("ignores a few pence of bag charge", () => {
    expect(cleanShopReceipt({ ...raw, total_pence: 650 }, TODAY).warnings).toEqual([])
  })

  it("falls back to today for a missing or future date, and says so", () => {
    expect(cleanShopReceipt({ ...raw, date: null }, TODAY)).toMatchObject({ date: TODAY, warnings: [expect.stringMatching(/date/)] })
    expect(cleanShopReceipt({ ...raw, date: "2027-01-01" }, TODAY)).toMatchObject({ date: TODAY, warnings: [expect.stringMatching(/future/)] })
  })

  it("copes with nothing useful", () => {
    const r = cleanShopReceipt({}, TODAY)
    expect(r.store).toBe("Shop")
    expect(r.lines).toEqual([])
    expect(r.totalPence).toBeNull()
    expect(r.warnings.length).toBe(3)
  })

  it("drops unknown storage values", () => {
    const r = cleanShopReceipt({ ...raw, lines: [{ name: "Bread", quantity: 0, price_pence: 120, storage: "bread bin" }] }, TODAY)
    expect(r.lines).toEqual([{ name: "Bread", quantity: 1, pricePence: 120, storage: null }])
  })
})

describe("validateShopReceipt", () => {
  const body = {
    store: "Aldi",
    date: "2026-12-07",
    totalPence: 300,
    savingsPence: 0,
    lines: [{ name: "Eggs 12", quantity: 1, pricePence: 300, storage: "cupboard" }],
  }

  it("accepts a checked receipt", () => {
    const r = validateShopReceipt(body, TODAY)
    expect("receipt" in r && r.receipt.lines[0]).toEqual({ name: "Eggs 12", quantity: 1, pricePence: 300, storage: "cupboard" })
  })

  it("needs a real date and at least one item", () => {
    expect(validateShopReceipt({ ...body, date: "2027-01-01" }, TODAY)).toEqual({ error: "Pick the date of the shop" })
    expect(validateShopReceipt({ ...body, date: "yesterday" }, TODAY)).toEqual({ error: "Pick the date of the shop" })
    expect(validateShopReceipt({ ...body, lines: [] }, TODAY)).toEqual({ error: "Add at least one item" })
    expect(validateShopReceipt(null, TODAY)).toEqual({ error: "No receipt" })
  })
})

describe("planStrips", () => {
  it("keeps a short photo in one piece, no wider than 1000px", () => {
    expect(planStrips(3000, 4000)).toMatchObject({ width: 1000, height: 1333, strips: [{ top: 0, height: 1333 }] })
    expect(planStrips(800, 600)).toMatchObject({ scale: 1, strips: [{ top: 0, height: 600 }] })
  })

  it("cuts a long receipt into overlapping strips that cover it all", () => {
    const plan = planStrips(1000, 4000)
    expect(plan.strips.length).toBe(4)
    for (let i = 1; i < plan.strips.length; i++) {
      const prev = plan.strips[i - 1]
      expect(plan.strips[i].top).toBeLessThan(prev.top + prev.height)
    }
    const last = plan.strips.at(-1)!
    expect(last.top + last.height).toBe(plan.height)
  })

  it("never makes more than the most strips allowed", () => {
    const plan = planStrips(1200, 30000)
    expect(plan.strips.length).toBeLessThanOrEqual(MAX_STRIPS)
    const last = plan.strips.at(-1)!
    expect(last.top + last.height).toBe(plan.height)
  })
})
