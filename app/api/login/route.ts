import { NextRequest, NextResponse } from "next/server"
import { SESSION_COOKIE, SESSION_SECONDS, createSessionToken, isCorrectPassphrase } from "@/lib/session"

const MAX_FAILURES = 10
const WINDOW_MS = 15 * 60 * 1000

// Failed attempts by IP address. This lives in memory, so each server instance
// counts on its own. It slows guessing down, but a long passphrase is what
// really protects the app.
const failures = new Map<string, { count: number; resetAt: number }>()

function redirect(request: NextRequest, path: string) {
  return NextResponse.redirect(new URL(path, request.url), 303)
}

export async function POST(request: NextRequest) {
  const now = Date.now()
  for (const [key, entry] of failures) if (entry.resetAt <= now) failures.delete(key)

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown"
  if ((failures.get(ip)?.count ?? 0) >= MAX_FAILURES) return redirect(request, "/login?error=wait")

  const form = await request.formData().catch(() => null)
  const passphrase = form?.get("passphrase")

  if (typeof passphrase !== "string" || !isCorrectPassphrase(passphrase)) {
    // Counted before the delay, so parallel guesses are counted too.
    const entry = failures.get(ip) ?? { count: 0, resetAt: now + WINDOW_MS }
    entry.count += 1
    failures.set(ip, entry)
    await new Promise((resolve) => setTimeout(resolve, 1000))
    return redirect(request, "/login?error=wrong")
  }

  failures.delete(ip)
  const response = redirect(request, "/")
  response.cookies.set(SESSION_COOKIE, createSessionToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_SECONDS,
  })
  return response
}
