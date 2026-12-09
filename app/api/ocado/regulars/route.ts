import { NextResponse } from "next/server"
import { z } from "zod"
import { supabaseAdmin } from "@/lib/supabase/server"
import { selectIn } from "@/lib/supabase/paged"
import { loadInsights } from "@/lib/orders/load-insights"

const KEY = "ocado_regulars"

async function skipped(): Promise<string[]> {
  const { data } = await supabaseAdmin.from("app_settings").select("value").eq("key", KEY).maybeSingle()
  const value = data?.value as { skipped?: unknown } | undefined
  return Array.isArray(value?.skipped) ? (value!.skipped as string[]) : []
}

// Things bought in at least half of the last 8 deliveries, to add to the basket alongside recipe ingredients
export async function GET() {
  try {
    const [insights, skip] = await Promise.all([loadInsights(), skipped()])
    const names = insights.regulars.map((r) => r.name)
    const profiles = await selectIn(names, (chunk) =>
      supabaseAdmin.from("product_profiles").select("product_name, ingredient_key").in("product_name", chunk),
    )
    const keyByName = new Map(profiles.map((p) => [p.product_name, p.ingredient_key]))
    return NextResponse.json({
      data: insights.regulars.map((r) => ({
        ...r,
        ingredientKey: keyByName.get(r.name) ?? null,
        included: !skip.includes(r.name),
      })),
    })
  } catch (error) {
    console.error("Failed to load regulars:", error)
    return NextResponse.json({ error: "Failed to load regulars" }, { status: 500 })
  }
}

const schema = z.object({ skipped: z.array(z.string().max(300)).max(500) })

export async function PUT(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  const { error } = await supabaseAdmin
    .from("app_settings")
    .upsert({ key: KEY, value: { skipped: parsed.data.skipped }, updated_at: new Date().toISOString() })
  if (error) return NextResponse.json({ error: "Failed to save" }, { status: 500 })
  return NextResponse.json({ success: true })
}
