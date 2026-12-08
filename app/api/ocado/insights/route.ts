import { NextResponse } from "next/server"
import { loadInsights } from "@/lib/orders/load-insights"

export async function GET() {
  try {
    return NextResponse.json({ data: await loadInsights() })
  } catch (error) {
    console.error("Failed to work out spending:", error)
    return NextResponse.json({ error: "Failed to work out spending" }, { status: 500 })
  }
}
