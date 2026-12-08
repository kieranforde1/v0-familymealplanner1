// Fallback for Ocado emails the parser can't read (e.g. after Ocado changes its layout):
// Claude pulls out the same fields from the email's text.

import { getAnthropicClient } from "@/lib/anthropic/client"
import { bodyToLines, ukDate, type EmailKind, type ParsedEmail } from "./parse-email"

const nullable = (schema: object) => ({ anyOf: [schema, { type: "null" }] })

const SYSTEM = `You read an Ocado (UK online supermarket) order email and pull out the order details as JSON.
- products: every product line in the order table, with quantity and the line's price in pence (as shown, for all of that quantity). Mark items listed under substitutes with substitute: true.
- returns: for receipts only, items listed as returned or unavailable, with quantity and the price per item in pence (0 when no payment was taken).
- delivery_date as YYYY-MM-DD. For a delivery-day email ("we'll be delivering ... today") use the date given in the request.
- Amounts in pence. Use null for anything the email doesn't say. Never include addresses or card details.`

export async function extractWithClaude(kind: EmailKind, body: string, sentAt: string): Promise<ParsedEmail> {
  const text = bodyToLines(body).join("\n").slice(0, 60000)
  const response = await getAnthropicClient().messages.create({
    model: "claude-opus-5-5",
    max_tokens: 8000,
    output_config: {
      effort: "low",
      format: {
        type: "json_schema",
        schema: {
          type: "object",
          properties: {
            delivery_date: nullable({ type: "string" }),
            slot: nullable({ type: "string" }),
            confirmation_ref: nullable({ type: "string" }),
            order_no: nullable({ type: "string" }),
            subtotal_pence: nullable({ type: "integer" }),
            savings_pence: nullable({ type: "integer" }),
            total_pence: nullable({ type: "integer" }),
            final_total_pence: nullable({ type: "integer" }),
            products: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  quantity: { type: "integer" },
                  price_pence: { type: "integer" },
                  substitute: { type: "boolean" },
                },
                required: ["name", "quantity", "price_pence", "substitute"],
                additionalProperties: false,
              },
            },
            returns: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  quantity: { type: "integer" },
                  unit_price_pence: { type: "integer" },
                },
                required: ["name", "quantity", "unit_price_pence"],
                additionalProperties: false,
              },
            },
          },
          required: [
            "delivery_date",
            "slot",
            "confirmation_ref",
            "order_no",
            "subtotal_pence",
            "savings_pence",
            "total_pence",
            "final_total_pence",
            "products",
            "returns",
          ],
          additionalProperties: false,
        },
      },
    },
    system: SYSTEM,
    messages: [
      {
        role: "user",
        content: `Email type: ${kind}. Sent ${sentAt} (UK date ${ukDate(sentAt)}).\n\n${text}`,
      },
    ],
  })
  if (response.stop_reason !== "end_turn") throw new Error(`Claude stopped early: ${response.stop_reason}`)
  const block = response.content.find((b) => b.type === "text")
  if (!block || block.type !== "text") throw new Error("Claude gave no answer")
  const d = JSON.parse(block.text)
  const date = typeof d.delivery_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.delivery_date) ? d.delivery_date : null
  const result: ParsedEmail = {
    kind,
    deliveryDate: kind === "delivery" ? date ?? ukDate(sentAt) : date,
    slot: d.slot,
    confirmationRef: d.confirmation_ref,
    orderNo: d.order_no,
    lines: (d.products ?? [])
      .filter((p: any) => p.name && p.quantity > 0)
      .map((p: any) => ({ name: p.name, quantity: p.quantity, pricePence: p.price_pence, ...(p.substitute ? { substitute: true } : {}) })),
    returns: (d.returns ?? [])
      .filter((r: any) => r.name && r.quantity > 0)
      .map((r: any) => ({ name: r.name, quantity: r.quantity, unitPricePence: r.unit_price_pence })),
    subtotalPence: d.subtotal_pence,
    savingsPence: d.savings_pence,
    totalPence: d.total_pence,
    finalTotalPence: d.final_total_pence,
    problems: [],
    warnings: ["Read by Claude"],
  }
  if (kind !== "receipt" && kind !== "cancelled" && result.lines.length === 0) result.problems.push("No products found")
  if (!result.deliveryDate && !result.orderNo) result.problems.push("No delivery date")
  return result
}
