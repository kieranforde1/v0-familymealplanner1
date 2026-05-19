import Anthropic from "@anthropic-ai/sdk"
import { NextResponse } from "next/server"

export const maxDuration = 60

export async function POST(req: Request) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: "ANTHROPIC_API_KEY is not configured" }, { status: 500 })
  }
  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  try {
    const { recipe, userPrompt, history } = await req.json()
    if (!recipe || !userPrompt) {
      return NextResponse.json({ error: "Missing recipe or userPrompt" }, { status: 400 })
    }

    const ingredientList = recipe.ingredients
      .map((i: any) => `${i.amount} ${i.item} (${i.category})`)
      .join("\n")

    const instructionList = recipe.instructions
      .map((inst: any, idx: number) => `${idx + 1}. ${inst.instruction ?? inst}`)
      .join("\n")

    // System prompt embeds the recipe so it's always available throughout the conversation
    const systemPrompt = `You are a helpful cooking assistant. The user is iteratively editing the following recipe:

**${recipe.name}**
Cooking time: ${recipe.cooking_time} minutes
Image emoji: ${recipe.image}

Ingredients:
${ingredientList}

Instructions:
${instructionList}

Each time the user requests a change, apply it to the MOST RECENT version of the recipe (visible in the conversation history if there have been prior edits) and return the COMPLETE updated recipe as valid JSON only — no markdown fences, no explanation. Use this exact shape:

{
  "name": "recipe name",
  "cooking_time": 30,
  "image": "emoji",
  "ingredients": [
    { "item": "ingredient name", "amount": "quantity and unit", "category": "fruit & veg | meat | dairy | cupboard | bread | freezer" }
  ],
  "instructions": ["step 1", "step 2"]
}

Keep all existing content unless the user's request requires changing it. Only modify what is necessary.`

    // Build messages: prior conversation history (user/assistant pairs) + new user turn
    type MessageParam = { role: "user" | "assistant"; content: string }
    const priorMessages: MessageParam[] = Array.isArray(history)
      ? history.map((m: any) => ({
          role: m.role as "user" | "assistant",
          content: m.content as string,
        }))
      : []

    const messages: MessageParam[] = [
      ...priorMessages,
      { role: "user", content: userPrompt },
    ]

    const response = await anthropic.messages.create({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 2048,
      system: systemPrompt,
      messages,
    })

    const raw = response.content[0].type === "text" ? response.content[0].text : ""
    const clean = raw.replace(/^```(?:json)?\n?/, "").replace(/\n?```$/, "").trim()
    const parsed = JSON.parse(clean)

    return NextResponse.json({ data: parsed })
  } catch (error) {
    console.error("[v0] Error applying suggestion:", error)
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Couldn't parse updated recipe from the response." }, { status: 422 })
    }
    return NextResponse.json({ error: "Failed to apply suggestion" }, { status: 500 })
  }
}
