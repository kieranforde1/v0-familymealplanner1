import Anthropic from "@anthropic-ai/sdk"
import { NextResponse } from "next/server"

export const maxDuration = 60

const client = new Anthropic()

const PROMPT = `You are a recipe extraction assistant. Analyze this image (which may be a TikTok screenshot, a photo of a handwritten or printed recipe card, or a screenshot of a recipe webpage) and extract the recipe it contains.

Return ONLY valid JSON with no markdown fences, no explanation, and no extra text. Use this exact shape:

{
  "name": "recipe name",
  "cooking_time": 30,
  "ingredients": [
    {
      "item": "ingredient name only, no amounts",
      "amount": "quantity and unit e.g. 2 tbsp, 400g, 1 large",
      "category": "one of: fruit & veg | meat | dairy | cupboard | bread | freezer"
    }
  ],
  "instructions": ["step 1", "step 2"]
}

Category guidance: "cupboard" covers dry goods, canned goods, oils, sauces, spices. "fruit & veg" covers all fresh produce. Use your best judgment for ambiguous items. cooking_time should be total minutes (prep + cook); estimate 30 if unknown.

If the image does not contain a recipe, return exactly: {"error": "No recipe found in image"}`

export async function POST(req: Request) {
  try {
    const { imageData, mediaType } = await req.json()

    if (!imageData || !mediaType) {
      return NextResponse.json({ error: "Missing imageData or mediaType" }, { status: 400 })
    }

    const supported = ["image/jpeg", "image/png", "image/gif", "image/webp"]
    if (!supported.includes(mediaType)) {
      return NextResponse.json(
        { error: "Unsupported format. Please use JPEG, PNG, WebP, or GIF." },
        { status: 400 },
      )
    }

    const message = await client.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 2048,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: {
                type: "base64",
                media_type: mediaType as "image/jpeg" | "image/png" | "image/gif" | "image/webp",
                data: imageData,
              },
            },
            { type: "text", text: PROMPT },
          ],
        },
      ],
    })

    const raw = message.content[0].type === "text" ? message.content[0].text : ""
    const clean = raw.replace(/^```(?:json)?\n?/, "").replace(/\n?```$/, "").trim()
    const parsed = JSON.parse(clean)

    if (parsed.error) {
      return NextResponse.json({ error: parsed.error }, { status: 422 })
    }

    return NextResponse.json({ data: parsed })
  } catch (error) {
    console.error("[v0] Error extracting recipe from image:", error)
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { error: "Couldn't parse a recipe from that image. Try a clearer photo." },
        { status: 422 },
      )
    }
    return NextResponse.json({ error: "Failed to extract recipe" }, { status: 500 })
  }
}
