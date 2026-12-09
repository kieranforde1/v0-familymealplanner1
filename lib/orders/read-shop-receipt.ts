// Claude reads a photo or PDF of a till receipt into items, for the review screen.

import { getAnthropicClient } from "@/lib/anthropic/client"
import { cleanShopReceipt, type ShopReceipt } from "./shop-receipt"

export const RECEIPT_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"] as const
export type ReceiptType = (typeof RECEIPT_TYPES)[number]

const nullable = (schema: object) => ({ anyOf: [schema, { type: "null" }] })

const SYSTEM = `You read a photo or scan of a UK supermarket or shop till receipt and list what was bought, as JSON.
- store: the shop's name as people say it (e.g. "Tesco", "Aldi", "M&S", "Co-op").
- date: the date of the shop, YYYY-MM-DD, or null if you can't see it.
- lines: one per product. Tills abbreviate: write each name out in full as it would appear on a pack (e.g. "TSCO SEMI SKMD MLK 4PT" -> "Tesco Semi Skimmed Milk 4 Pints"), keeping the brand and pack size when shown. quantity is how many were bought; price_pence is what was paid for the whole line after any discount printed directly under it. A line like "2 @ £1.50" means quantity 2, price 300.
- storage: where it's kept at home: fridge (chilled: milk, meat, fish, cheese, yoghurt, salad, most fresh veg and fruit that's bought chilled), freezer (frozen food), cupboard (everything else, including bread, tins, bananas, onions, potatoes, drinks and non-food). Use null only if you can't tell what the item is.
- Leave out bag charges, deposits, cashback, coupons, payment and change lines, and anything that isn't a product. Leave out voided or refunded items.
- savings_pence: multibuy, loyalty-card (e.g. Clubcard, Nectar) or other savings listed separately and not already taken off a line; 0 if none.
- total_pence: the total paid; null if you can't see it.
- All amounts in pence. Never include card numbers, names or addresses.`

export interface ReceiptFile {
  data: string
  mediaType: ReceiptType
}

/** One PDF, or one or more photos: a long receipt comes as overlapping strips, top to bottom */
export async function readShopReceipt(files: ReceiptFile[], today: string): Promise<ShopReceipt> {
  const blocks = files.map((f) =>
    f.mediaType === "application/pdf"
      ? { type: "document" as const, source: { type: "base64" as const, media_type: "application/pdf" as const, data: f.data } }
      : {
          type: "image" as const,
          source: { type: "base64" as const, media_type: f.mediaType as Exclude<ReceiptType, "application/pdf">, data: f.data },
        },
  )
  const ask =
    files.length > 1
      ? `Today is ${today}. These ${files.length} pictures are one receipt cut into strips, top to bottom. Each strip overlaps the next a little: count a line seen in two strips once.`
      : `Today is ${today}. Read this receipt.`

  const response = await getAnthropicClient().messages.create({
    model: "claude-opus-5-5",
    max_tokens: 16000,
    output_config: {
      effort: "medium",
      format: {
        type: "json_schema",
        schema: {
          type: "object",
          properties: {
            store: nullable({ type: "string" }),
            date: nullable({ type: "string" }),
            total_pence: nullable({ type: "integer" }),
            savings_pence: { type: "integer" },
            lines: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  quantity: { type: "integer" },
                  price_pence: { type: "integer" },
                  storage: nullable({ type: "string", enum: ["fridge", "cupboard", "freezer"] }),
                },
                required: ["name", "quantity", "price_pence", "storage"],
                additionalProperties: false,
              },
            },
          },
          required: ["store", "date", "total_pence", "savings_pence", "lines"],
          additionalProperties: false,
        },
      },
    },
    system: SYSTEM,
    messages: [{ role: "user", content: [...blocks, { type: "text", text: ask }] }],
  })
  if (response.stop_reason === "refusal") throw new Error("Claude couldn't read this receipt")
  if (response.stop_reason !== "end_turn") throw new Error(`Claude stopped early: ${response.stop_reason}`)
  const block = response.content.find((b) => b.type === "text")
  if (!block || block.type !== "text") throw new Error("Claude gave no answer")
  return cleanShopReceipt(JSON.parse(block.text), today)
}
