import type Anthropic from "@anthropic-ai/sdk"
import { getAnthropicClient } from "@/lib/anthropic/client"
import { NextResponse } from "next/server"

export const maxDuration = 60

const SUPPORTED = ["image/jpeg", "image/png", "image/gif", "image/webp"]

const PROMPT = `You are a recipe extraction assistant. Analyze the provided image(s) — which may be TikTok screenshots, photos of recipe cards, or screenshots of recipe webpages — and extract the recipe they contain. If multiple images are provided, combine the information from all of them into a single complete recipe.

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

Category guidance: "cupboard" covers dry goods, tins and jars (including chopped tomatoes, coconut milk, mayonnaise), stock, oils, sauces, pastes, dried herbs and spices. "fruit & veg" covers all fresh produce, including fresh herbs, garlic, ginger and chillies. "meat" includes fish. "freezer" is only for things bought frozen. cooking_time should be total minutes (prep + cook); estimate 30 if unknown.

If the image(s) do not contain a recipe, return exactly: {"error": "No recipe found in image"}`

export async function POST(req: Request) {
  try {
    const anthropic = getAnthropicClient()
    const body = await req.json()

    // Accept both { images: [...] } and legacy { imageData, mediaType }
    let images: { imageData: string; mediaType: string }[]
    if (body.images) {
      images = body.images
    } else if (body.imageData) {
      images = [{ imageData: body.imageData, mediaType: body.mediaType }]
    } else {
      return NextResponse.json({ error: "Missing image data" }, { status: 400 })
    }

    if (images.length === 0 || images.length > 4) {
      return NextResponse.json({ error: "Provide between 1 and 4 images" }, { status: 400 })
    }

    for (const img of images) {
      if (!SUPPORTED.includes(img.mediaType)) {
        return NextResponse.json(
          { error: "Unsupported format. Please use JPEG, PNG, WebP, or GIF." },
          { status: 400 },
        )
      }
    }

    const content: Anthropic.MessageParam["content"] = [
      ...images.map((img) => ({
        type: "image" as const,
        source: {
          type: "base64" as const,
          media_type: img.mediaType as "image/jpeg" | "image/png" | "image/gif" | "image/webp",
          data: img.imageData,
        },
      })),
      { type: "text" as const, text: PROMPT },
    ]

    const response = await anthropic.messages.create({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 1024,
      messages: [{ role: "user", content }],
    })

    const raw = response.content[0].type === "text" ? response.content[0].text : ""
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
