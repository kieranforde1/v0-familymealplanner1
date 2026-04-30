import Anthropic from "@anthropic-ai/sdk"
import { NextResponse } from "next/server"

export const maxDuration = 60

const client = new Anthropic()

export async function POST(req: Request) {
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

    const stream = new ReadableStream({
      async start(controller) {
        const enc = new TextEncoder()
        const messageStream = client.messages.stream({
          model: "claude-sonnet-4-6",
          max_tokens: 1024,
          messages: [{ role: "user", content: prompt }],
        })
        for await (const event of messageStream) {
          if (
            event.type === "content_block_delta" &&
            event.delta.type === "text_delta"
          ) {
            controller.enqueue(enc.encode(event.delta.text))
          }
        }
        controller.close()
      },
    })

    return new Response(stream, {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    })
  } catch (error) {
    console.error("[v0] Error generating suggestions:", error)
    const message = error instanceof Error ? error.message : "Failed to generate suggestions"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
