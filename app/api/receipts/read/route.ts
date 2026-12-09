import { NextResponse } from "next/server"
import { readShopReceipt, RECEIPT_TYPES, type ReceiptType } from "@/lib/orders/read-shop-receipt"
import { ukDate } from "@/lib/orders/parse-email"

export const maxDuration = 60

// Vercel caps a request body at 4.5 MB; the page shrinks photos well below this first
const MAX_BYTES = 4 * 1024 * 1024

// Reads a photo or PDF of a shop's till receipt. Nothing is saved: the page shows what was
// read for checking, then sends it to POST /api/receipts. The file itself isn't kept.
export async function POST(request: Request) {
  try {
    const form = await request.formData()
    const files = form.getAll("file").filter((f): f is File => f instanceof File)
    if (files.length === 0) return NextResponse.json({ error: "No file" }, { status: 400 })
    if (files.length > 8) return NextResponse.json({ error: "Too many pictures" }, { status: 400 })
    if (files.some((f) => !RECEIPT_TYPES.includes(f.type as ReceiptType))) {
      return NextResponse.json({ error: "Use a photo (JPEG, PNG or WebP) or a PDF" }, { status: 400 })
    }
    if (files.length > 1 && files.some((f) => f.type === "application/pdf")) {
      return NextResponse.json({ error: "Send one PDF on its own" }, { status: 400 })
    }
    if (files.reduce((sum, f) => sum + f.size, 0) > MAX_BYTES) {
      return NextResponse.json({ error: "That file is too big (4 MB at most)" }, { status: 413 })
    }
    const parts = await Promise.all(
      files.map(async (f) => ({ data: Buffer.from(await f.arrayBuffer()).toString("base64"), mediaType: f.type as ReceiptType })),
    )
    const receipt = await readShopReceipt(parts, ukDate(new Date().toISOString()))
    return NextResponse.json({ receipt })
  } catch (error: any) {
    console.error("Failed to read receipt:", error)
    return NextResponse.json({ error: error?.message ?? "Couldn't read the receipt" }, { status: 500 })
  }
}
