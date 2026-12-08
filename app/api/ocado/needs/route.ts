import { loadNeeds } from "@/lib/ocado/db"
import { NextResponse } from "next/server"

// The week's ingredients, added up across recipes. ?listId= picks a shopping
// list; without it, the newest list is used.
export async function GET(req: Request) {
  try {
    const listId = new URL(req.url).searchParams.get("listId")
    const { list, needs } = await loadNeeds(listId)
    if (!list) return NextResponse.json({ error: "Shopping list not found" }, { status: 404 })
    return NextResponse.json({ data: { list, needs } })
  } catch (error) {
    console.error("[ocado] Error loading needs:", error)
    return NextResponse.json({ error: "Failed to load the week's ingredients" }, { status: 500 })
  }
}
