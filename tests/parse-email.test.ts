import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { bodyToLines, emailKind, parseOcadoEmail } from "@/lib/orders/parse-email"

const fixture = (name: string) => readFileSync(join(__dirname, "fixtures/ocado", name), "utf8")

describe("emailKind", () => {
  it("tells the emails apart", () => {
    expect(emailKind("Confirmation of your order")).toBe("confirmation")
    expect(emailKind("Confirmation of your order changes")).toBe("changes")
    expect(emailKind("Your upcoming Ocado delivery")).toBe("delivery")
    expect(emailKind("Your receipt and updates for today’s delivery")).toBe("receipt")
    expect(emailKind("Kieran, your 2026 round-up is here")).toBe("other")
  })
})

describe("parseOcadoEmail", () => {
  it("reads a confirmation", () => {
    const e = parseOcadoEmail("Confirmation of your order", fixture("confirmation.txt"), "2026-09-22T10:56:18Z")
    expect(e.deliveryDate).toBe("2026-09-26")
    expect(e.confirmationRef).toBe("1000000000001")
    expect(e.slot).toBe("9:00am - 10:00am")
    expect(e.lines).toHaveLength(6)
    expect(e.lines[1]).toEqual({ name: "Ella's Kitchen Tomato & Basil Melty Sticks Baby Snack 7+ Months", quantity: 7, pricePence: 845 })
    expect(e.subtotalPence).toBe(3000)
    expect(e.problems).toEqual([])
    expect(JSON.stringify(e)).not.toMatch(/Test Street|0000 has/)
  })

  it("reads changes, including a moved slot", () => {
    const e = parseOcadoEmail("Confirmation of your order changes", fixture("changes.txt"), "2026-09-24T16:29:09Z")
    expect(e.deliveryDate).toBe("2026-09-29")
    expect(e.confirmationRef).toBe("1000000000001")
    expect(e.lines.map((l) => l.name)).toEqual(["Brancott Estate Classic Sauvignon Blanc", "Ocado British Chicken Breast Fillets"])
    expect(e.problems).toEqual([])
  })

  it("reads the delivery-day email with substitutes", () => {
    const e = parseOcadoEmail("Your upcoming Ocado delivery", fixture("delivery.txt"), "2026-08-15T00:18:43Z")
    expect(e.deliveryDate).toBe("2026-08-15")
    expect(e.orderNo).toBe("1673502808713")
    expect(e.lines).toHaveLength(6)
    expect(e.lines[5]).toEqual({ name: "Flash Direct to Floor Cleaner Lemon", quantity: 1, pricePence: 275, substitute: true })
    expect(e.savingsPence).toBe(294)
    expect(e.totalPence).toBe(2347)
    expect(e.problems).toEqual([])
  })

  it("uses the UK date for the delivery day", () => {
    const e = parseOcadoEmail("Your upcoming Ocado delivery", fixture("delivery.txt"), "2026-08-14T23:30:00Z")
    expect(e.deliveryDate).toBe("2026-08-15")
  })

  it("reads returns from a receipt, with per-item prices", () => {
    const e = parseOcadoEmail("Your receipt and updates for today’s delivery", fixture("receipt.txt"), "2026-09-19T12:48:36Z")
    expect(e.orderNo).toBe("1926902981890")
    expect(e.deliveryDate).toBe("2026-09-19")
    expect(e.returns).toEqual([
      { name: "Carte D'Or Indulgent Chocolate Ice Cream Tub 900ml", quantity: 1, unitPricePence: 390 },
      { name: "M&S Taste Buds Cheesy Pizza", quantity: 3, unitPricePence: 130 },
      { name: "Ocado British Chicken Breast Fillets", quantity: 2, unitPricePence: 490 },
      { name: "Bendicks Bittermints", quantity: 1, unitPricePence: 0 },
    ])
    expect(e.totalPence).toBe(23130)
    expect(e.finalTotalPence).toBe(21370)
  })

  it("reads an HTML body", () => {
    const html = `<html><head><style>td{}</style></head><body><table><tr><td>Delivery date: 26 September 2026 Order reference: 123456789 Sub total (estimated): &pound;5.50</td></tr></table>
      <table><tr><th>Product</th><th>Qty</th><th>Price to pay (&pound;)</th></tr>
      <tr><td><a href="#">M&amp;S Spring Onions</a></td><td>2</td><td><span>&pound;</span> 1.40</td></tr>
      <tr><td>Carte D&#39;Or Ice Cream</td><td>1</td><td>&pound; 4.10</td></tr></table></body></html>`
    const e = parseOcadoEmail("Confirmation of your order", html, "2026-09-22T10:56:18Z")
    expect(e.lines).toEqual([
      { name: "M&S Spring Onions", quantity: 2, pricePence: 140 },
      { name: "Carte D'Or Ice Cream", quantity: 1, pricePence: 410 },
    ])
    expect(e.problems).toEqual([])
  })

  it("flags an email it can't read", () => {
    const e = parseOcadoEmail("Confirmation of your order", "Something new", "2026-09-22T10:56:18Z")
    expect(e.problems.length).toBeGreaterThan(0)
  })

  it("splits HTML into cells", () => {
    expect(bodyToLines("<td>a</td><td>b<br>c</td>")).toEqual(["a", "b", "c"])
  })
})
