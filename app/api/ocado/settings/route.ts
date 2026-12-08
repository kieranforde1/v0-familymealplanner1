import { loadSettings, saveSettings, settingsSchema } from "@/lib/ocado/db"
import { NextResponse } from "next/server"

export async function GET() {
  try {
    return NextResponse.json({ data: await loadSettings() })
  } catch (error) {
    console.error("[ocado] Error loading settings:", error)
    return NextResponse.json({ error: "Failed to load settings" }, { status: 500 })
  }
}

export async function PUT(req: Request) {
  try {
    const parsed = settingsSchema.safeParse(await req.json())
    if (!parsed.success) return NextResponse.json({ error: "Invalid settings" }, { status: 400 })
    await saveSettings(parsed.data)
    return NextResponse.json({ data: parsed.data })
  } catch (error) {
    console.error("[ocado] Error saving settings:", error)
    return NextResponse.json({ error: "Failed to save settings" }, { status: 500 })
  }
}
