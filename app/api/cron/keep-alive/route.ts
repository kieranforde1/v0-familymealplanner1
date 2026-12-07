import { supabaseAdmin } from "@/lib/supabase/server"
import { isCronRequest } from "@/lib/session"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"

// Supabase's free tier pauses a project after 7 days with no database
// activity. Vercel Cron (vercel.json) and a GitHub Actions workflow both call
// this route with "Authorization: Bearer <CRON_SECRET>". It runs a trivial read
// query, which counts as activity and keeps the project from being paused.
export async function GET(request: Request) {
  if (!isCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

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
