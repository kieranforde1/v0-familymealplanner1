import Anthropic from "@anthropic-ai/sdk"
import { NextResponse } from "next/server"

export const maxDuration = 60

const client = new Anthropic()

export async function POST(req: Request) {
  try {
    const { recipe, userPrompt } = await req.json()
    if (!recipe || !userPrompt) {
      return NextResponse.json({ error: "Missing recipe or userPrompt" }, { status: 400 })
    }

    const ingredientList = recipe.ingredients
      .map((i: any) => `${i.amount} ${i.item} (${i.category})`)
      .join("\n")

    const instructionList = recipe.instructions
      .map((inst: any, idx: number) => `${idx + 1}. ${inst.instruction ?? inst}`)
      .join("\n")

    const prompt = `You are a helpful cooking assistant. Here is a recipe:

**${recipe.name}**
Cooking time: ${recipe.cooking_time} minutes
Image emoji: ${recipe.image}

Ingredients:
${ingredientList}

Instructions:
${instructionList}

The user has requested the following change: "${userPrompt}"

Apply the requested change and return the complete updated recipe as valid JSON only — no markdown fences, no explanation. Use this exact shape:

{
  "name": "recipe name",
  "cooking_time": 30,
  "image": "${recipe.image}",
  "ingredients": [
    { "item": "ingredient name", "amount": "quantity and unit", "category": "fruit & veg | meat | dairy | cupboard | bread | freezer" }
  ],
  "instructions": ["step 1", "step 2"]
}

Keep all existing content unless the user's request requires changing it. Only modify what is necessary.`

    const message = await client.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 2048,
      messages: [{ role: "user", content: prompt }],
    })

    const raw = message.content[0].type === "text" ? message.content[0].text : ""
    const clean = raw.replace(/^```(?:json)?\n?/, "").replace(/\n?```$/, "").trim()
    const parsed = JSON.parse(clean)

    return NextResponse.json({ data: parsed })
  } catch (error) {
    console.error("[v0] Error applying suggestion:", error)
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Couldn't parse updated recipe from Claude's response." }, { status: 422 })
    }
    return NextResponse.json({ error: "Failed to apply suggestion" }, { status: 500 })
  }
}
