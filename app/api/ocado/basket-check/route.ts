import { NextResponse } from "next/server"
import { z } from "zod"
import { loadCatalogue } from "@/lib/ocado/catalogue"
import { loadSettings } from "@/lib/ocado/db"
import { checkBasket, readBasket } from "@/lib/ocado/quick-list"

export const maxDuration = 60

const schema = z.object({ text: z.string().min(1).max(30000) })

// The pasted Ocado basket page → items that could be bought more cheaply, from products the app knows
export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Paste your basket first" }, { status: 400 })
  try {
    const [catalogue, settings] = await Promise.all([loadCatalogue(), loadSettings()])
    const items = await readBasket(parsed.data.text, catalogue)
    return NextResponse.json({ data: checkBasket(items, catalogue, settings) })
  } catch (error: any) {
    console.error("Failed to check the basket:", error)
    return NextResponse.json({ error: "Couldn't check the basket" }, { status: 500 })
  }
}
