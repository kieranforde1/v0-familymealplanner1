import { NextResponse } from "next/server"
import { loadStock } from "@/lib/orders/stock"

export async function GET() {
  try {
    return NextResponse.json({ data: await loadStock() })
  } catch (error) {
    console.error("Failed to load stock:", error)
    return NextResponse.json({ error: "Failed to load stock" }, { status: 500 })
  }
}
