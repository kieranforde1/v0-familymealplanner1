import { addProductsForIngredient, loadLinkedProducts, productInputSchema } from "@/lib/ocado/db"
import { filterMatchingProducts } from "@/lib/ocado/match-products"
import { NextResponse } from "next/server"
import { z } from "zod"

// Products linked to an ingredient: ?ingredient=olive%20oil
export async function GET(req: Request) {
  try {
    const key = new URL(req.url).searchParams.get("ingredient")
    if (!key) return NextResponse.json({ error: "ingredient is required" }, { status: 400 })
    const products = await loadLinkedProducts([key])
    return NextResponse.json({ data: products.get(key) ?? [] })
  } catch (error) {
    console.error("[ocado] Error loading products:", error)
    return NextResponse.json({ error: "Failed to load products" }, { status: 500 })
  }
}

const bodySchema = z.object({
  ingredientKey: z.string().trim().min(1).max(200),
  products: z.array(z.unknown()).min(1).max(50),
  // Ask Claude to drop products that aren't really the ingredient
  check: z.boolean().optional(),
})

// Adds products for an ingredient. Used by the review screen, the paste box and
// the browser extension. Products that can't be read are reported, not saved.
export async function POST(req: Request) {
  try {
    const body = bodySchema.safeParse(await req.json())
    if (!body.success) return NextResponse.json({ error: "Send { ingredientKey, products: [...] }" }, { status: 400 })

    const valid = []
    const problems: string[] = []
    for (const raw of body.data.products) {
      const parsed = productInputSchema.safeParse(raw)
      if (parsed.success) valid.push(parsed.data)
      else problems.push(parsed.error.issues.map((i) => i.message).join("; "))
    }
    const key = body.data.ingredientKey.toLowerCase()
    let toSave = valid
    let removed: string[] = []
    let checked = false
    if (body.data.check && valid.length) {
      const result = await filterMatchingProducts(key, valid)
      toSave = result.kept
      removed = result.removed.map((p) => p.name)
      checked = result.checked
    }
    const saved = toSave.length ? await addProductsForIngredient(key, toSave) : 0
    return NextResponse.json(
      { data: { saved, problems, removed, checked } },
      { status: saved === 0 && problems.length ? 400 : 200 },
    )
  } catch (error) {
    console.error("[ocado] Error saving products:", error)
    return NextResponse.json({ error: "Failed to save products" }, { status: 500 })
  }
}
