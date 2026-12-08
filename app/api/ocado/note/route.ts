import { NextResponse } from "next/server"
import { z } from "zod"
import { loadCatalogue } from "@/lib/ocado/catalogue"
import { loadSettings } from "@/lib/ocado/db"
import { planNote, readNote } from "@/lib/ocado/quick-list"

export const maxDuration = 60

const schema = z.object({ text: z.string().min(1).max(8000) })

// A pasted shopping note → what to buy on Ocado, best value first, with questions where the note is vague
export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Paste a note first" }, { status: 400 })
  try {
    const [catalogue, settings] = await Promise.all([loadCatalogue(), loadSettings()])
    const items = await readNote(parsed.data.text, catalogue)
    return NextResponse.json({ items: planNote(items, catalogue, settings) })
  } catch (error: any) {
    console.error("Failed to read the note:", error)
    return NextResponse.json({ error: "Couldn't read the note" }, { status: 500 })
  }
}
