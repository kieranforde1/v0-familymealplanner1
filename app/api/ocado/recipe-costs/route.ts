import { NextResponse } from "next/server"
import { supabaseAdmin } from "@/lib/supabase/server"
import { loadLinkedProducts } from "@/lib/ocado/db"
import { recipeCost, withOrderHistory } from "@/lib/ocado/recipe-cost"
import { loadCatalogue } from "@/lib/ocado/catalogue"
import { ingredientKey } from "@/lib/shopping/aggregate"

// Cost per portion of every recipe, from saved Ocado prices or, failing those, past orders
export async function GET() {
  try {
    const { data, error } = await supabaseAdmin
      .from("recipes")
      .select("id, name, servings, ingredients ( item, amount, category )")
    if (error) throw error
    const recipes = (data as any[]) ?? []
    const keys = Array.from(new Set(recipes.flatMap((r) => (r.ingredients ?? []).map((i: any) => ingredientKey(i.item)))))
    const [saved, catalogue] = await Promise.all([loadLinkedProducts(keys), loadCatalogue()])
    const products = withOrderHistory(saved, catalogue)
    const costs: Record<string, ReturnType<typeof recipeCost>> = {}
    for (const r of recipes) {
      const cost = recipeCost(r, products)
      // A cost without the meat or fish in it would read as a bargain it isn't
      if (cost.priced > 0 && cost.mainPriced) costs[r.id] = cost
    }
    return NextResponse.json({ costs })
  } catch (error) {
    console.error("Failed to work out recipe costs:", error)
    return NextResponse.json({ error: "Failed to work out recipe costs" }, { status: 500 })
  }
}
