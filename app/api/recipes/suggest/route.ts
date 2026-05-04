import Anthropic from "@anthropic-ai/sdk"
import { NextResponse } from "next/server"

export const maxDuration = 60

export async function POST(req: Request) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: "ANTHROPIC_API_KEY is not configured" }, { status: 500 })
  }
  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  try {
    const { recipe, userPrompt } = await req.json()
    if (!recipe) return NextResponse.json({ error: "Missing recipe" }, { status: 400 })

    const ingredientList = recipe.ingredients
      .map((i: any) => `${i.amount} ${i.item} (${i.category})`)
      .join("\n")

    const instructionList = recipe.instructions
      .map((inst: any, idx: number) => `${idx + 1}. ${inst.instruction ?? inst}`)
      .join("\n")

    const userRequest = userPrompt
      ? `\n\nThe user has specifically requested: "${userPrompt}". Make sure one suggestion directly addresses this.`
      : ""

    const prompt = `You are a helpful cooking assistant. Here is a recipe:

**${recipe.name}**
Cooking time: ${recipe.cooking_time} minutes
Image emoji: ${recipe.image}

Ingredients:
${ingredientList}

Instructions:
${instructionList}

Generate exactly 3 specific, actionable improvements to this recipe. Each must be a complete, ready-to-save version of the recipe — not just advice. Return ONLY valid JSON (no markdown fences, no explanation) as an array of exactly 3 objects with this shape:

[
  {
    "title": "Short improvement label, e.g. Make it vegetarian",
    "summary": "One sentence explaining what changes and why it's better",
    "name": "updated recipe name if changed, otherwise same",
    "cooking_time": 30,
    "image": "${recipe.image}",
    "ingredients": [
      { "item": "ingredient name", "amount": "quantity and unit", "category": "fruit & veg | meat | dairy | cupboard | bread | freezer" }
    ],
    "instructions": ["step 1", "step 2"]
  }
]

Focus suggestions on: healthier swaps, quicker prep, bolder flavour, or dietary adaptations. Each suggestion must be distinct. Keep the same image emoji unless you're renaming the dish entirely.${userRequest}`

    const response = await anthropic.messages.create({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 4096,
      messages: [{ role: "user", content: prompt }],
    })

    const raw = response.content[0].type === "text" ? response.content[0].text : ""
    const clean = raw.replace(/^```(?:json)?\n?/, "").replace(/\n?```$/, "").trim()
    const parsed = JSON.parse(clean)

    return NextResponse.json({ data: parsed })
  } catch (error) {
    console.error("[suggest] Error:", error)
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Couldn't parse suggestions. Please try again." }, { status: 422 })
    }
    const message = error instanceof Error ? error.message : "Failed to generate suggestions"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
