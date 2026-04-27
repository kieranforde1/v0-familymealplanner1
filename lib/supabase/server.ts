import { createServerClient as createSupabaseServerClient } from "@supabase/ssr"
import { createClient } from "@supabase/supabase-js"
import { cookies } from "next/headers"

let _supabaseAdmin: ReturnType<typeof createClient> | null = null

export function getSupabaseAdmin() {
  if (!_supabaseAdmin) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY

    if (!url || !key) {
      console.error("[v0] Missing Supabase environment variables")
      console.error("[v0] NEXT_PUBLIC_SUPABASE_URL:", url ? "Set" : "Missing")
      console.error("[v0] SUPABASE_SERVICE_ROLE_KEY:", key ? "Set" : "Missing")
      throw new Error("Missing Supabase environment variables")
    }

    _supabaseAdmin = createClient(url, key, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })
  }
  return _supabaseAdmin
}

export const supabaseAdmin = {
  from: (table: string) => getSupabaseAdmin().from(table),
}

export function createServerClient(cookieStore: Awaited<ReturnType<typeof cookies>>) {
  return createSupabaseServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
        } catch {
          // The `setAll` method was called from a Server Component.
          // This can be ignored if you have middleware refreshing
          // user sessions.
        }
      },
    },
  })
}

export async function getSupabaseServerClient() {
  const cookieStore = await cookies()
  return createServerClient(cookieStore)
}
