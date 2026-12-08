// Asks Claude which Ocado search results really are the ingredient, so that a
// search for "cheddar" doesn't save cheddar crisps, or "lemon" lemon curd.

import { getAnthropicClient } from "@/lib/anthropic/client"

const SYSTEM = `You check grocery search results for a meal-planning app. Given an ingredient from a recipe and a numbered list of products from a supermarket search, decide which products a cook would buy to use as that ingredient.

Keep a product if it is the ingredient itself, in any brand, pack size or packaging (loose, bagged, multipack, own-brand or branded). Remove products that merely contain or are flavoured with the ingredient, ready meals, snacks, and different products with a similar name. When unsure, keep it: the user reviews the list afterwards.`

export interface MatchResult<T> {
  kept: T[]
  removed: T[]
  // False when Claude couldn't be asked; everything is kept then
  checked: boolean
}

export async function filterMatchingProducts<T extends { name: string; pack_size?: string | null }>(
  ingredient: string,
  products: T[],
): Promise<MatchResult<T>> {
  if (products.length === 0) return { kept: [], removed: [], checked: true }

  const list = products.map((p, i) => `${i}. ${p.name}${p.pack_size ? ` (${p.pack_size})` : ""}`).join("\n")
  try {
    const response = await getAnthropicClient().messages.create({
      model: "claude-opus-5-5",
      max_tokens: 2000,
      output_config: {
        effort: "low",
        format: {
          type: "json_schema",
          schema: {
            type: "object",
            properties: {
              keep: { type: "array", items: { type: "integer" }, description: "Numbers of the products to keep" },
            },
            required: ["keep"],
            additionalProperties: false,
          },
        },
      },
      system: SYSTEM,
      messages: [{ role: "user", content: `Ingredient: ${ingredient}\n\nProducts:\n${list}` }],
    })

    if (response.stop_reason !== "end_turn") throw new Error(`stopped: ${response.stop_reason}`)
    const text = response.content.find((b) => b.type === "text")
    if (!text || text.type !== "text") throw new Error("no answer")
    const keep = new Set<number>(JSON.parse(text.text).keep)
    return {
      kept: products.filter((_, i) => keep.has(i)),
      removed: products.filter((_, i) => !keep.has(i)),
      checked: true,
    }
  } catch (error) {
    console.error("[ocado] Couldn't check products with Claude, keeping all:", error)
    return { kept: products, removed: [], checked: false }
  }
}
