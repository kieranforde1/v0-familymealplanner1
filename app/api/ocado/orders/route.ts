import { NextResponse } from "next/server"
import { supabaseAdmin } from "@/lib/supabase/server"

// Recent Ocado orders and shop trips, and emails that couldn't be read
export async function GET() {
  try {
    const [{ data: orders, error }, { data: failed, error: fError }] = await Promise.all([
      supabaseAdmin
        .from("ocado_orders")
        .select("id, delivery_date, store, slot, status, source, total_pence, final_total_pence, ocado_order_lines ( quantity ), ocado_order_returns ( quantity, unit_price_pence )")
        .order("delivery_date", { ascending: false })
        .limit(20),
      supabaseAdmin.from("ocado_emails").select("message_id, kind, sent_at, error").eq("status", "failed").order("sent_at", { ascending: false }).limit(20),
    ])
    if (error) throw error
    if (fError) throw fError
    return NextResponse.json({
      orders: (orders ?? []).map(({ ocado_order_lines, ocado_order_returns, ...o }) => ({
        ...o,
        items: ocado_order_lines.reduce((a, l) => a + l.quantity, 0),
        returned: ocado_order_returns.reduce((a, r) => a + r.quantity, 0),
      })),
      failed: failed ?? [],
    })
  } catch (error) {
    console.error("Failed to load orders:", error)
    return NextResponse.json({ error: "Failed to load orders" }, { status: 500 })
  }
}
