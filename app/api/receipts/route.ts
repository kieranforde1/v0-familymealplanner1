import { NextResponse } from "next/server"
import { deleteShopReceipt, refreshProfiles, saveShopReceipt, syncStock } from "@/lib/orders/db"
import { validateShopReceipt } from "@/lib/orders/shop-receipt"
import { ukDate } from "@/lib/orders/parse-email"

export const maxDuration = 60

// Saves a checked shop receipt, works out what the new products are and adds them to stock
export async function POST(request: Request) {
  try {
    const checked = validateShopReceipt(await request.json(), ukDate(new Date().toISOString()))
    if ("error" in checked) return NextResponse.json({ error: checked.error }, { status: 400 })
    const { id, duplicate } = await saveShopReceipt(checked.receipt)
    if (!duplicate) {
      // Up to 40 new names here; Refresh on the Stock page picks up any more
      await refreshProfiles(40)
      await syncStock()
    }
    return NextResponse.json({ id, duplicate })
  } catch (error: any) {
    console.error("Failed to save receipt:", error)
    return NextResponse.json({ error: error?.message ?? "Couldn't save the receipt" }, { status: 500 })
  }
}

// Takes a shop trip back out (e.g. saved by mistake), with what it added to stock
export async function DELETE(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id")
    if (!id) return NextResponse.json({ error: "No id" }, { status: 400 })
    if (!(await deleteShopReceipt(id))) return NextResponse.json({ error: "Not a shop receipt" }, { status: 404 })
    return NextResponse.json({ ok: true })
  } catch (error: any) {
    console.error("Failed to delete receipt:", error)
    return NextResponse.json({ error: error?.message ?? "Couldn't delete" }, { status: 500 })
  }
}
