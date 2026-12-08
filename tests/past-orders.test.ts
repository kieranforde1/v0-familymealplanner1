import { describe, expect, it } from "vitest"
import { readPastOrders } from "@/lib/orders/past-orders"

describe("readPastOrders", () => {
  it("reads the prompt's JSON shape, with £ strings", () => {
    const { orders, skipped } = readPastOrders(
      JSON.stringify({
        orders: [
          {
            delivery_date: "2026-09-24",
            order_no: "1234567890",
            status: "delivered",
            total: "£98.12",
            items: [
              { name: "Semi Skimmed Milk 2.27L", quantity: 2, price: "£3.30" },
              { name: "Bananas", quantity: 1, price: "95p" },
            ],
          },
        ],
      }),
    )
    expect(skipped).toEqual([])
    expect(orders).toEqual([
      {
        deliveryDate: "2026-09-24",
        orderNo: "1234567890",
        status: "delivered",
        totalPence: 9812,
        lines: [
          { name: "Semi Skimmed Milk 2.27L", quantity: 2, pricePence: 330 },
          { name: "Bananas", quantity: 1, pricePence: 95 },
        ],
      },
    ])
  })

  it("accepts a bare array, a code fence, numbers in pounds and written-out dates", () => {
    const text =
      '```json\n[{"date":"Thursday 24th September 2026","order_number":42,"total":12.5,"items":[{"name":"Eggs","price":2.1}]},' +
      '{"delivery_date":"01/10/2026","status":"Cancelled","items":[]}]\n```'
    const { orders } = readPastOrders(text)
    expect(orders[0]).toMatchObject({ deliveryDate: "2026-09-24", orderNo: "42", totalPence: 1250 })
    expect(orders[0].lines).toEqual([{ name: "Eggs", quantity: 1, pricePence: 210 }])
    expect(orders[1]).toMatchObject({ deliveryDate: "2026-10-01", status: "cancelled", lines: [] })
  })

  it("skips orders with no date or no items, and rejects non-JSON", () => {
    const { orders, skipped } = readPastOrders('{"orders":[{"items":[{"name":"x"}]},{"delivery_date":"2026-09-01","items":[]}]}')
    expect(orders).toEqual([])
    expect(skipped).toHaveLength(2)
    expect(() => readPastOrders("not json")).toThrow(/valid JSON/)
    expect(() => readPastOrders('{"foo":1}')).toThrow(/list of orders/)
  })
})
