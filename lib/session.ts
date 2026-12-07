import { createHash, createHmac, timingSafeEqual } from "node:crypto"

// The login gate: one shared passphrase for the whole app. After a correct
// passphrase the browser gets a cookie holding an expiry date and a signature.
// The passphrase itself is never stored in the cookie.

export const SESSION_COOKIE = "session"
export const SESSION_SECONDS = 60 * 60 * 24 * 90 // 90 days

const MIN_PASSPHRASE_LENGTH = 12
const MIN_SECRET_LENGTH = 32

// Returns null if the gate isn't set up. Callers treat that as "nobody gets
// in", so a missing environment variable locks the app instead of opening it.
function getConfig() {
  const passphrase = process.env.APP_PASSPHRASE ?? ""
  const secret = process.env.SESSION_SECRET ?? ""
  if (passphrase.length < MIN_PASSPHRASE_LENGTH || secret.length < MIN_SECRET_LENGTH) return null
  return { passphrase, secret }
}

export function isGateConfigured(): boolean {
  return getConfig() !== null
}

// Hashing first gives both sides the same length, which timingSafeEqual needs.
function safeEqual(a: string, b: string): boolean {
  const hash = (value: string) => createHash("sha256").update(value).digest()
  return timingSafeEqual(hash(a), hash(b))
}

// The passphrase is part of what's signed, so changing it signs everyone out.
function sign(expires: string, config: { passphrase: string; secret: string }): string {
  return createHmac("sha256", config.secret).update(`${expires}:${config.passphrase}`).digest("base64url")
}

export function isCorrectPassphrase(attempt: string): boolean {
  const config = getConfig()
  return config !== null && safeEqual(attempt, config.passphrase)
}

export function createSessionToken(): string {
  const config = getConfig()
  if (!config) throw new Error("The login gate is not configured")
  const expires = String(Math.floor(Date.now() / 1000) + SESSION_SECONDS)
  return `${expires}.${sign(expires, config)}`
}

export function isValidSessionToken(token: string | undefined): boolean {
  const config = getConfig()
  if (!config || !token) return false
  const [expires, signature, ...rest] = token.split(".")
  if (!expires || !signature || rest.length > 0 || !/^\d+$/.test(expires)) return false
  return safeEqual(signature, sign(expires, config)) && Number(expires) > Date.now() / 1000
}

// For cron routes, which are called by a scheduler that has no cookie.
export function isCronRequest(request: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  return safeEqual(request.headers.get("authorization") ?? "", `Bearer ${secret}`)
}
