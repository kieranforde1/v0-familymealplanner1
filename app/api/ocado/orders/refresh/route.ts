import { NextResponse } from "next/server"
import { refreshProfiles, syncStock, unprofiledProducts } from "@/lib/orders/db"

export const maxDuration = 60

// Works out what new products are (Claude, up to 40 at a time) and rebuilds stock from recent deliveries.
// Call again while `remaining` is above 0.
export async function POST() {
  try {
    const profiled = await refreshProfiles(40)
    const stockRows = await syncStock()
    const remaining = (await unprofiledProducts()).length
    return NextResponse.json({ profiled, stockRows, remaining })
  } catch (error: any) {
    console.error("Failed to refresh orders:", error)
    return NextResponse.json({ error: error?.message ?? "Failed to refresh" }, { status: 500 })
  }
}
