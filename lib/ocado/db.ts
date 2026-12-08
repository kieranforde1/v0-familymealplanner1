// Database access for the Ocado basket. Server only.

import { supabaseAdmin } from "@/lib/supabase/server"
import { aggregateNeeds, type Need } from "@/lib/shopping/aggregate"
import { z } from "zod"
import { parsePackSize } from "./pack-size"
import type { LinkedProduct, PlanItem } from "./plan"
import { DEFAULT_SETTINGS, type SelectionSettings } from "./select-product"

const SETTINGS_KEY = "ocado_selection"

export async function loadNeeds(listId?: string | null): Promise<{ list: { id: string; name: string } | null; needs: Need[] }> {
  let query = supabaseAdmin
    .from("shopping_lists")
    .select("id, name, shopping_list_recipes ( recipe_id, portions )")
    .order("created_at", { ascending: false })
    .limit(1)
  if (listId) query = query.eq("id", listId)
  const { data: lists, error } = await query
  if (error) throw error
  const list = (lists as any[] | null)?.[0]
  if (!list) return { list: null, needs: [] }

  const links: { recipe_id: string; portions: number | null }[] = list.shopping_list_recipes ?? []
  const recipeIds = links.map((r) => r.recipe_id)
  if (recipeIds.length === 0) return { list: { id: list.id, name: list.name }, needs: [] }

  const [{ data: recipes, error: recipesError }, { data: pantry, error: pantryError }] = await Promise.all([
    supabaseAdmin.from("recipes").select("id, name, servings, ingredients ( item, amount, category )").in("id", recipeIds),
    supabaseAdmin.from("pantry_items").select("item"),
  ])
  if (recipesError) throw recipesError
  if (pantryError) throw pantryError

  const portions: Record<string, number> = {}
  for (const r of (recipes as any[]) ?? []) {
    const wanted = links.find((l) => l.recipe_id === r.id)?.portions
    if (wanted) portions[r.name] = wanted
  }
  const needs = aggregateNeeds((recipes as any[]) ?? [], ((pantry as any[]) ?? []).map((p) => p.item), portions)
  return { list: { id: list.id, name: list.name }, needs }
}

export async function loadLinkedProducts(keys: string[]): Promise<Map<string, LinkedProduct[]>> {
  const byKey = new Map<string, LinkedProduct[]>()
  if (keys.length === 0) return byKey
  const { data, error } = await supabaseAdmin
    .from("ingredient_product_links")
    .select("id, ingredient_key, status, ocado_products (*)")
    .in("ingredient_key", keys)
  if (error) throw error
  for (const row of (data as any[]) ?? []) {
    if (!row.ocado_products) continue
    const product: LinkedProduct = { ...row.ocado_products, pack_qty: Number(row.ocado_products.pack_qty), link_id: row.id, status: row.status }
    const list = byKey.get(row.ingredient_key) ?? []
    list.push(product)
    byKey.set(row.ingredient_key, list)
  }
  return byKey
}

const ruleSchema = z.object({
  headroomPence: z.number().min(0).max(10000),
  headroomPercent: z.number().min(0).max(10),
  overbuyFactor: z.number().min(1).max(100).nullable(),
})

export const settingsSchema = z.object({
  rules: z.object({ "long-life": ruleSchema, chilled: ruleSchema, fresh: ruleSchema }),
  maxPacks: z.number().int().min(1).max(50),
})

export async function loadSettings(): Promise<SelectionSettings> {
  const { data, error } = await supabaseAdmin.from("app_settings").select("value").eq("key", SETTINGS_KEY).maybeSingle()
  if (error) throw error
  const parsed = settingsSchema.safeParse((data as any)?.value)
  return parsed.success ? parsed.data : DEFAULT_SETTINGS
}

export async function saveSettings(settings: SelectionSettings): Promise<void> {
  const { error } = await supabaseAdmin
    .from("app_settings")
    .upsert({ key: SETTINGS_KEY, value: settings, updated_at: new Date().toISOString() })
  if (error) throw error
}

// What the app, the extension or a pasted list can send for one product.
// Either pack_qty + pack_unit, or pack_size text such as "4 x 400g".
export const productInputSchema = z
  .object({
    sku: z.string().trim().min(1).max(100).nullish(),
    name: z.string().trim().min(1).max(300),
    url: z.string().trim().url().max(1000).nullish(),
    pack_size: z.string().trim().max(100).nullish(),
    pack_qty: z.number().positive().nullish(),
    pack_unit: z.enum(["g", "ml", "each"]).nullish(),
    price_pence: z.number().int().positive().nullish(),
    price: z.number().positive().nullish(), // pounds
    multibuy_count: z.number().int().min(2).nullish(),
    multibuy_price_pence: z.number().int().positive().nullish(),
    available: z.boolean().nullish(),
  })
  .transform((p, ctx) => {
    const pack =
      p.pack_qty && p.pack_unit ? { qty: p.pack_qty, unit: p.pack_unit } : parsePackSize(p.pack_size ?? p.name)
    if (!pack) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Can't tell the pack size of "${p.name}"` })
      return z.NEVER
    }
    const price = p.price_pence ?? (p.price ? Math.round(p.price * 100) : null)
    if (!price) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `No price for "${p.name}"` })
      return z.NEVER
    }
    return {
      sku: p.sku ?? null,
      name: p.name,
      url: p.url ?? null,
      pack_qty: pack.qty,
      pack_unit: pack.unit,
      price_pence: price,
      multibuy_count: p.multibuy_count ?? null,
      multibuy_price_pence: p.multibuy_price_pence ?? null,
      available: p.available ?? true,
      updated_at: new Date().toISOString(),
    }
  })

export type ProductInput = z.output<typeof productInputSchema>

/** Saves products (updating any with the same SKU) and links them to an ingredient. */
export async function addProductsForIngredient(ingredientKey: string, products: ProductInput[]): Promise<number> {
  let linked = 0
  for (const product of products) {
    let id: string | null = null
    if (product.sku) {
      const { data, error } = await supabaseAdmin.from("ocado_products").upsert(product, { onConflict: "sku" }).select("id").single()
      if (error) throw error
      id = (data as any).id
    } else {
      // No SKU: match on URL or exact name so pasting the same list twice doesn't duplicate
      const match = product.url
        ? await supabaseAdmin.from("ocado_products").select("id").eq("url", product.url).limit(1)
        : await supabaseAdmin.from("ocado_products").select("id").eq("name", product.name).is("sku", null).limit(1)
      if (match.error) throw match.error
      const existing = (match.data as any[])?.[0]
      if (existing) {
        const { error } = await supabaseAdmin.from("ocado_products").update(product).eq("id", existing.id)
        if (error) throw error
        id = existing.id
      } else {
        const { data, error } = await supabaseAdmin.from("ocado_products").insert(product).select("id").single()
        if (error) throw error
        id = (data as any).id
      }
    }
    const { error: linkError } = await supabaseAdmin
      .from("ingredient_product_links")
      .upsert({ ingredient_key: ingredientKey, product_id: id }, { onConflict: "ingredient_key,product_id", ignoreDuplicates: true })
    if (linkError) throw linkError
    linked++
  }
  return linked
}

export interface BasketRun {
  id: string
  shopping_list_id: string | null
  items: PlanItem[]
  total_pence: number
  status: "draft" | "approved" | "pushed"
  created_at: string
  updated_at: string
}
