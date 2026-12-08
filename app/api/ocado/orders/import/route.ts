import { NextResponse } from "next/server"
import { z } from "zod"
import { applyPastOrder } from "@/lib/orders/db"
import { readPastOrders } from "@/lib/orders/past-orders"

export const maxDuration = 60

const schema = z.object({ text: z.string().min(2).max(2_000_000) })

// Past orders pasted from the Ocado account (see PAST_ORDERS_PROMPT). Run /api/ocado/orders/refresh afterwards.
export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Paste the orders JSON" }, { status: 400 })
  let read
  try {
    read = readPastOrders(parsed.data.text)
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "Couldn't read that" }, { status: 400 })
  }
  if (read.orders.length > 200) return NextResponse.json({ error: "Paste 200 orders or fewer at a time" }, { status: 400 })
  const counts = { added: 0, updated: 0, kept: 0 }
  const failed: string[] = []
  // Oldest first, so if two land on the same day the later one wins
  for (const order of [...read.orders].sort((a, b) => a.deliveryDate.localeCompare(b.deliveryDate))) {
    try {
      counts[await applyPastOrder(order)]++
    } catch (e: any) {
      console.error("Failed to save a pasted order:", e)
      failed.push(`${order.deliveryDate}: ${e?.message ?? "couldn't save"}`)
    }
  }
  return NextResponse.json({ ...counts, skipped: read.skipped, failed })
}
