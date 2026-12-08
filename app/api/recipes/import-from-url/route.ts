import { getAnthropicClient } from "@/lib/anthropic/client"
import { NextResponse } from "next/server"

export const maxDuration = 60

const PROMPT = `You are a recipe extraction assistant. Extract the recipe from the provided webpage content.

Return ONLY valid JSON with no markdown fences, no explanation, and no extra text. Use this exact shape:

{
  "name": "recipe name",
  "cooking_time": 30,
  "servings": 4,
  "ingredients": [
    {
      "item": "ingredient name only, no amounts",
      "amount": "quantity and unit e.g. 2 tbsp, 400g, 1 large",
      "category": "one of: fruit & veg | meat | dairy | cupboard | bread | freezer"
    }
  ],
  "instructions": ["step 1", "step 2"]
}

Category guidance: "cupboard" covers dry goods, tins and jars (including chopped tomatoes, coconut milk, mayonnaise), stock, oils, sauces, pastes, dried herbs and spices. "fruit & veg" covers all fresh produce, including fresh herbs, garlic, ginger and chillies. "meat" includes fish. "freezer" is only for things bought frozen. cooking_time should be total minutes (prep + cook); estimate 30 if unknown. servings should be the number of portions; default to 4 if unknown.

If the content does not contain a recipe, return exactly: {"error": "No recipe found on that page"}`

function extractTextFromHtml(html: string): string {
  // Prefer JSON-LD Recipe schema if present — most recipe sites include it
  const ldJsonMatches = html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)
  for (const match of ldJsonMatches) {
    try {
      const data = JSON.parse(match[1])
      const schemas = Array.isArray(data) ? data : [data]
      for (const schema of schemas) {
        const type = schema["@type"]
        if (type === "Recipe" || (Array.isArray(type) && type.includes("Recipe"))) {
          return JSON.stringify(schema)
        }
      }
    } catch {
      // malformed JSON-LD — fall through to text extraction
    }
  }

  // Strip scripts, styles, nav, footer, and tags; collapse whitespace
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<nav[\s\S]*?<\/nav>/gi, "")
    .replace(/<footer[\s\S]*?<\/footer>/gi, "")
    .replace(/<header[\s\S]*?<\/header>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, 12000)
}

export async function POST(req: Request) {
  try {
    const anthropic = getAnthropicClient()
    const { url } = await req.json()

    if (!url || typeof url !== "string") {
      return NextResponse.json({ error: "Missing URL" }, { status: 400 })
    }

    let parsedUrl: URL
    try {
      parsedUrl = new URL(url)
    } catch {
      return NextResponse.json({ error: "Invalid URL" }, { status: 400 })
    }

    if (!["http:", "https:"].includes(parsedUrl.protocol)) {
      return NextResponse.json({ error: "Only http and https URLs are supported" }, { status: 400 })
    }

    const pageRes = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; RecipeImporter/1.0)",
        "Accept": "text/html,application/xhtml+xml",
      },
      signal: AbortSignal.timeout(15000),
    })

    if (!pageRes.ok) {
      return NextResponse.json(
        { error: `Could not fetch that page (${pageRes.status})` },
        { status: 422 },
      )
    }

    const contentType = pageRes.headers.get("content-type") ?? ""
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
      return NextResponse.json({ error: "URL does not point to an HTML page" }, { status: 422 })
    }

    const html = await pageRes.text()
    const pageText = extractTextFromHtml(html)

    const response = await anthropic.messages.create({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 1024,
      messages: [{ role: "user", content: `${PROMPT}\n\nPage content:\n${pageText}` }],
    })

    const raw = response.content[0].type === "text" ? response.content[0].text : ""
    const clean = raw.replace(/^```(?:json)?\n?/, "").replace(/\n?```$/, "").trim()
    const parsed = JSON.parse(clean)

    if (parsed.error) {
      return NextResponse.json({ error: parsed.error }, { status: 422 })
    }

    return NextResponse.json({ data: parsed })
  } catch (error) {
    console.error("[import-from-url] Error:", error)
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Couldn't parse a recipe from that page." }, { status: 422 })
    }
    if (error instanceof Error && error.name === "TimeoutError") {
      return NextResponse.json({ error: "The page took too long to load." }, { status: 422 })
    }
    return NextResponse.json({ error: "Failed to import recipe from URL" }, { status: 500 })
  }
}
