import { NextResponse } from "next/server"
import { z } from "zod"
import { addToFreezer, loadStock } from "@/lib/orders/stock"
import { supabaseAdmin } from "@/lib/supabase/server"

export async function GET() {
  try {
    return NextResponse.json({ data: await loadStock() })
  } catch (error) {
    console.error("Failed to load stock:", error)
    return NextResponse.json({ error: "Failed to load stock" }, { status: 500 })
  }
}

const schema = z
  .object({
    // A home-cooked meal (quantity = portions), or something by name (quantity = packs)
    recipe_id: z.string().uuid().optional(),
    name: z.string().trim().min(1).max(200).optional(),
    quantity: z.number().positive().max(100),
  })
  .refine((b) => b.recipe_id || b.name, { message: "Give a recipe or a name" })

// Adds something to the freezer by hand
export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  try {
    let name = parsed.data.name
    if (parsed.data.recipe_id) {
      const { data: recipe } = await supabaseAdmin.from("recipes").select("name").eq("id", parsed.data.recipe_id).maybeSingle()
      if (!recipe) return NextResponse.json({ error: "No such recipe" }, { status: 404 })
      name = recipe.name
    }
    const data = await addToFreezer({ name: name!, quantity: parsed.data.quantity, recipeId: parsed.data.recipe_id })
    return NextResponse.json({ data })
  } catch (error) {
    console.error("Failed to add to the freezer:", error)
    return NextResponse.json({ error: "Failed to add to the freezer" }, { status: 500 })
  }
}
