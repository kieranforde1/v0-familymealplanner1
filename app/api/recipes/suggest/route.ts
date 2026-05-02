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
      .map((i: any) => `${i.amount} ${i.item}`)
      .join(", ")

    const instructionList = recipe.instructions
      .map((inst: any, idx: number) => `${idx + 1}. ${inst.instruction ?? inst}`)
      .join("\n")

    const userRequest = userPrompt ? `\n\nThe user has also asked: "${userPrompt}". Incorporate this into your suggestions.` : ""

    const prompt = `You are a helpful cooking assistant reviewing a family recipe. Here is the recipe:

**${recipe.name}**
Cooking time: ${recipe.cooking_time} minutes
Ingredients: ${ingredientList}

Instructions:
${instructionList}

Suggest 3–5 specific, practical improvements. Only include sections where you have genuine suggestions:

- **Technique** – better methods, timing tips, equipment
- **Flavour** – seasoning, balance, complementary ingredients
- **Efficiency** – prep shortcuts, make-ahead steps, batch cooking
- **Substitutions** – healthier swaps or useful alternatives
- **Serving** – presentation, pairings, portions

Keep each suggestion concise and actionable. Use markdown formatting.${userRequest}`

    const stream = anthropic.messages.stream({
      model: "claude-3-5-haiku-20241022",
      max_tokens: 1024,
      messages: [{ role: "user", content: prompt }],
    })

    const readable = new ReadableStream({
      async start(controller) {
        const enc = new TextEncoder()
        try {
          for await (const event of stream) {
            if (
              event.type === "content_block_delta" &&
              event.delta.type === "text_delta"
            ) {
              controller.enqueue(enc.encode(event.delta.text))
            }
          }
        } catch (err) {
          console.error("[suggest] Stream error:", err)
          controller.error(err)
        } finally {
          controller.close()
        }
      },
    })

    return new Response(readable, {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    })
  } catch (error) {
    console.error("[v0] Error generating suggestions:", error)
    const message = error instanceof Error ? error.message : "Failed to generate suggestions"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
