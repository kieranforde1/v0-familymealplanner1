import { supabaseAdmin } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

// Baskets that were added to Ocado or bought, newest first, for spend history
export async function GET() {
  try {
    const { data, error } = await supabaseAdmin
      .from("basket_runs")
      .select("id, created_at, updated_at, total_pence, status, shopping_lists ( name )")
      .in("status", ["pushed", "bought"])
      .order("created_at", { ascending: false })
      .limit(52)
    if (error) throw error
    const rows = ((data as any[]) ?? []).map((r) => ({
      id: r.id,
      date: r.updated_at ?? r.created_at,
      totalPence: r.total_pence,
      status: r.status,
      listName: r.shopping_lists?.name ?? null,
    }))
    return NextResponse.json({ data: rows })
  } catch (error) {
    console.error("[ocado] Error loading spend history:", error)
    return NextResponse.json({ error: "Failed to load spend history" }, { status: 500 })
  }
}
