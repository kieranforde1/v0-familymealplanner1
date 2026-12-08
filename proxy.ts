import { NextRequest, NextResponse } from "next/server"
import { SESSION_COOKIE, isExtensionRequest, isValidSessionToken } from "@/lib/session"

// Everything needs a valid login cookie except these exact paths. They're
// listed in full, not matched by file extension, because a rule like "allow
// .png" would also let /api/anything.png through.
const OPEN_PATHS = new Set([
  "/login",
  "/api/login",
  "/api/cron/keep-alive", // checks CRON_SECRET itself
  "/manifest.webmanifest",
  "/manifest-icon-192.png",
  "/manifest-icon-512.png",
  "/apple-icon",
  "/icon.svg",
])

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (OPEN_PATHS.has(pathname) || isValidSessionToken(request.cookies.get(SESSION_COOKIE)?.value)) {
    return NextResponse.next()
  }

  // The Ocado browser extension uses a token instead of the login cookie
  if ((pathname === "/api/ocado" || pathname.startsWith("/api/ocado/")) && isExtensionRequest(request)) {
    return NextResponse.next()
  }

  if (pathname === "/api" || pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Not logged in" }, { status: 401 })
  }

  return NextResponse.redirect(new URL("/login", request.url), 303)
}

export const config = {
  // Next.js's own built files. They hold no data and the login page needs them.
  matcher: "/((?!_next/static/).*)",
}
