import { replaceRecipeParts } from "@/lib/recipes/replace-parts"
import { supabaseAdmin } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: recipeId } = await params
    const { data, error } = await supabaseAdmin
      .from("recipe_versions")
      .select("id, created_at, snapshot")
      .eq("recipe_id", recipeId)
      .order("created_at", { ascending: false })
      .limit(10)
    if (error) throw error
    return NextResponse.json({ data })
  } catch (error) {
    console.error("[versions] GET error:", error)
    return NextResponse.json({ error: "Failed to fetch versions" }, { status: 500 })
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: recipeId } = await params
    const { versionId } = await req.json()
    if (!versionId) return NextResponse.json({ error: "Missing versionId" }, { status: 400 })

    // Fetch the snapshot to restore
    const { data: version, error: fetchError } = await supabaseAdmin
      .from("recipe_versions")
      .select("snapshot")
      .eq("id", versionId)
      .eq("recipe_id", recipeId)
      .single()
    if (fetchError || !version) return NextResponse.json({ error: "Version not found" }, { status: 404 })

    const snap = version.snapshot as any
    const { name, cooking_time, image, ingredients, instructions } = snap

    // Save current state as a version before restoring
    const { data: currentRecipe } = await supabaseAdmin
      .from("recipes")
      .select(`*, ingredients(*), instructions(*)`)
      .eq("id", recipeId)
      .single()

    if (currentRecipe) {
      const snapshot = {
        name: currentRecipe.name,
        cooking_time: currentRecipe.cooking_time,
        image: currentRecipe.image,
        ingredients: currentRecipe.ingredients.map((i: any) => ({
          item: i.item, amount: i.amount, category: i.category,
        })),
        instructions: currentRecipe.instructions
          .sort((a: any, b: any) => a.step_number - b.step_number)
          .map((i: any) => i.instruction),
      }
      await supabaseAdmin.from("recipe_versions").insert({ recipe_id: recipeId, snapshot })
    }

    // Update recipe row
    const { error: updateError } = await supabaseAdmin.from("recipes").update({
      name, cooking_time, image, updated_at: new Date().toISOString(),
    }).eq("id", recipeId)
    if (updateError) throw updateError

    await replaceRecipeParts(recipeId, ingredients ?? [], instructions ?? [])

    // Prune old versions
    const { data: allVersions } = await supabaseAdmin
      .from("recipe_versions")
      .select("id, created_at")
      .eq("recipe_id", recipeId)
      .order("created_at", { ascending: false })
    if (allVersions && allVersions.length > 10) {
      const toDelete = allVersions.slice(10).map((v: any) => v.id)
      await supabaseAdmin.from("recipe_versions").delete().in("id", toDelete)
    }

    // Return restored recipe
    const { data: restoredRecipe } = await supabaseAdmin
      .from("recipes")
      .select(`*, ingredients(*), instructions(*)`)
      .eq("id", recipeId)
      .single()

    return NextResponse.json({ data: restoredRecipe })
  } catch (error) {
    console.error("[versions] POST error:", error)
    return NextResponse.json({ error: "Failed to restore version" }, { status: 500 })
  }
}
