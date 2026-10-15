import { supabaseAdmin } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"

// Supabase's free tier pauses a project after 7 days with no database
// activity. A Vercel Cron Job (see vercel.json) hits this route every few
// days to run a trivial read query, which counts as activity and keeps the
// project from being paused.
export async function GET() {
  try {
    const { error } = await supabaseAdmin.from("recipes").select("id").limit(1)

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
    }

    return NextResponse.json({ ok: true, pingedAt: new Date().toISOString() })
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    )
  }
}
