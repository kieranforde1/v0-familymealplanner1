// Works out what each Ocado product is (once per product name): which recipe
// ingredient it is, its spending category, where it's kept, how long it lasts,
// its pack size and brand.

import { getAnthropicClient } from "@/lib/anthropic/client"

export const SPEND_CATEGORIES = [
  "fruit & veg",
  "meat & fish",
  "dairy & eggs",
  "bakery",
  "cupboard",
  "frozen",
  "ready meals",
  "snacks & treats",
  "drinks",
  "alcohol",
  "baby & kids",
  "household",
  "toiletries & health",
] as const
export type SpendCategory = (typeof SPEND_CATEGORIES)[number]

export const STORAGE = ["fridge", "freezer", "cupboard", "fruit bowl", "none"] as const
export type Storage = (typeof STORAGE)[number]

export interface ProductProfile {
  product_name: string
  ingredient_key: string | null
  category: SpendCategory
  storage: Storage
  life_days: number | null
  pack_qty: number | null
  pack_unit: "g" | "ml" | "each" | null
  brand: string | null
  own_label: boolean
}

const SYSTEM = `You classify UK supermarket products (from Ocado orders and shop receipts) for a family meal-planning app.

For each product give:
- ingredient: the recipe ingredient it is, chosen from the given list of ingredient names when one fits (e.g. "Ocado British Chicken Breast Fillets" is "chicken breast"). Use a short plain name not in the list for a basic cooking ingredient that isn't there, and for everyday food the family keeps in stock (bread, ham, salami, crumpets, baked beans). Use null for snacks, drinks, household, toiletries, sweets, cereals and ready meals.
- category: one of the spending categories.
- storage: where it's kept at home. "none" for anything that isn't food or drink.
- life_days: typical days from delivery until it should be eaten, as a supermarket's minimum life guarantee would give it (fresh chicken ~4, milk ~6, berries ~3, bread ~4, hard cheese ~14, apples ~14). Frozen food, tins, dried goods, alcohol and non-food: null.
- pack_qty and pack_unit: the amount in one pack in g, ml or each, from the name or a typical pack (e.g. "Ocado British Chicken Breast Fillets" is about 300 g; "6 Unsmoked Back Bacon Rashers" is 6 each). null when you can't tell. Give it the way a recipe would measure it: stock pots and concentrates as the ml of stock they make ("8 Chicken Stock Pot" is 4000 ml), stock cubes as each, and a bunch or a whole head by weight (a bunch of spring onions is about 100 g, a whole celery about 400 g), not as 1 each.
- brand: the brand, e.g. "Ocado", "M&S", "Heinz".
- own_label: true when it's Ocado's own range.`

const BATCH = 25
// Batches run side by side so a Refresh fits in one serverless request
const PARALLEL = 4
export const PROFILES_PER_CALL = BATCH * PARALLEL

const nullable = (schema: object) => ({ anyOf: [schema, { type: "null" }] })

/**
 * Profiles names in batches, PARALLEL at a time. A batch that fails is left for the next
 * call; only if every batch fails is it an error.
 */
export async function profileProducts(names: string[], ingredientKeys: string[]): Promise<ProductProfile[]> {
  const batches: string[][] = []
  for (let i = 0; i < names.length; i += BATCH) batches.push(names.slice(i, i + BATCH))
  const out: ProductProfile[] = []
  let lastError: unknown = null
  for (let i = 0; i < batches.length; i += PARALLEL) {
    const results = await Promise.allSettled(batches.slice(i, i + PARALLEL).map((b) => profileBatch(b, ingredientKeys)))
    for (const r of results) {
      if (r.status === "fulfilled") out.push(...r.value)
      else {
        lastError = r.reason
        console.error("Couldn't profile a batch of products:", r.reason)
      }
    }
  }
  if (out.length === 0 && lastError) throw lastError
  return out
}

async function profileBatch(names: string[], ingredientKeys: string[]): Promise<ProductProfile[]> {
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
            products: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  n: { type: "integer", description: "The product's number" },
                  ingredient: nullable({ type: "string" }),
                  category: { type: "string", enum: [...SPEND_CATEGORIES] },
                  storage: { type: "string", enum: [...STORAGE] },
                  life_days: nullable({ type: "integer" }),
                  pack_qty: nullable({ type: "number" }),
                  pack_unit: nullable({ type: "string", enum: ["g", "ml", "each"] }),
                  brand: nullable({ type: "string" }),
                  own_label: { type: "boolean" },
                },
                required: ["n", "ingredient", "category", "storage", "life_days", "pack_qty", "pack_unit", "brand", "own_label"],
                additionalProperties: false,
              },
            },
          },
          required: ["products"],
          additionalProperties: false,
        },
      },
    },
    system: SYSTEM,
    messages: [
      {
        role: "user",
        content: `Ingredient names used in the family's recipes:\n${ingredientKeys.join(", ")}\n\nProducts:\n${names
          .map((n, i) => `${i}. ${n}`)
          .join("\n")}`,
      },
    ],
  })
  if (response.stop_reason !== "end_turn") throw new Error(`Claude stopped early: ${response.stop_reason}`)
  const text = response.content.find((b) => b.type === "text")
  if (!text || text.type !== "text") throw new Error("Claude gave no answer")
  const parsed: { products: any[] } = JSON.parse(text.text)

  const out: ProductProfile[] = []
  for (const p of parsed.products) {
    const name = names[p.n]
    if (!name) continue
    out.push({
      product_name: name,
      ingredient_key: p.ingredient ? String(p.ingredient).toLowerCase().trim() : null,
      category: SPEND_CATEGORIES.includes(p.category) ? p.category : "cupboard",
      storage: STORAGE.includes(p.storage) ? p.storage : "cupboard",
      life_days: typeof p.life_days === "number" && p.life_days > 0 ? Math.round(p.life_days) : null,
      pack_qty: typeof p.pack_qty === "number" && p.pack_qty > 0 ? p.pack_qty : null,
      pack_unit: p.pack_qty && ["g", "ml", "each"].includes(p.pack_unit) ? p.pack_unit : null,
      brand: p.brand || null,
      own_label: !!p.own_label,
    })
  }
  return out
}
