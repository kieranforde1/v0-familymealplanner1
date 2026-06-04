import { getAnthropicClient } from "@/lib/anthropic/client"
import { NextResponse } from "next/server"

export const maxDuration = 60

export async function POST(req: Request) {
  try {
    const anthropic = getAnthropicClient()
    const { ingredients, servings } = await req.json()
    if (!ingredients || !Array.isArray(ingredients) || ingredients.length === 0) {
      return NextResponse.json({ error: "Missing ingredients" }, { status: 400 })
    }

    const servingsCount = typeof servings === "number" && servings > 0 ? servings : 4
    const ingredientList = ingredients
      .map((i: any) => `${i.amount} ${i.item}`.trim())
      .join("\n")

    const prompt = `Estimate the total calorie content of a recipe that makes ${servingsCount} portions, using these ingredients:

${ingredientList}

Include typical cooking fats (oil, butter) if the dish implies them but they aren't listed. Use standard nutritional values. Return ONLY valid JSON with no markdown fences:

{"calories_per_portion": 450}

Round to the nearest 10.`

    const response = await anthropic.messages.create({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 64,
      messages: [{ role: "user", content: prompt }],
    })

    const raw = response.content[0].type === "text" ? response.content[0].text : ""
    const clean = raw.replace(/^```(?:json)?\n?/, "").replace(/\n?```$/, "").trim()
    const parsed = JSON.parse(clean)

    return NextResponse.json({ data: parsed })
  } catch (error) {
    console.error("[estimate-calories] Error:", error)
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Couldn't parse calorie estimate" }, { status: 422 })
    }
    return NextResponse.json({ error: "Failed to estimate calories" }, { status: 500 })
  }
}
