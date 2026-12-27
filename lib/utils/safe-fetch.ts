import { lookup } from "node:dns/promises"
import { isIP } from "node:net"

export const MAX_HTML_BYTES = 2 * 1024 * 1024 // 2 MB
const MAX_REDIRECTS = 5

export class SafeFetchError extends Error {
  status: number
  constructor(message: string, status = 422) {
    super(message)
    this.name = "SafeFetchError"
    this.status = status
  }
}

function isPrivateIpv4Octets(a: number, b: number, c: number): boolean {
  return (
    a === 0 ||
    a === 10 ||
    (a === 100 && b >= 64 && b <= 127) ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0 && c === 0) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  )
}

function expandIpv6(ip: string): number[] | null {
  let addr = ip.toLowerCase()
  const zoneIdx = addr.indexOf("%")
  if (zoneIdx !== -1) addr = addr.slice(0, zoneIdx)

  // Handle dotted-quad tail like ::ffff:127.0.0.1
  const lastColon = addr.lastIndexOf(":")
  if (lastColon !== -1 && addr.includes(".")) {
    const ipv4Tail = addr.slice(lastColon + 1)
    if (isIP(ipv4Tail) !== 4) return null
    const [a, b, c, d] = ipv4Tail.split(".").map(Number)
    const hi = ((a << 8) | b).toString(16)
    const lo = ((c << 8) | d).toString(16)
    addr = `${addr.slice(0, lastColon)}:${hi}:${lo}`
  }

  const halves = addr.split("::")
  if (halves.length > 2) return null
  const left = halves[0] ? halves[0].split(":") : []
  const right = halves.length === 2 && halves[1] ? halves[1].split(":") : []
  const missing = 8 - (left.length + right.length)
  if ((halves.length === 1 && missing !== 0) || missing < 0) return null

  const groups = [...left, ...Array<string>(missing).fill("0"), ...right]
  if (groups.length !== 8) return null
  const nums = groups.map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? Number.parseInt(g, 16) : Number.NaN))
  return nums.some(Number.isNaN) ? null : nums
}

export function isPrivateIp(rawIp: string): boolean {
  const ip = rawIp.replace(/^\[|\]$/g, "").trim()
  const kind = isIP(ip)
  if (kind === 4) {
    const [a, b, c] = ip.split(".").map(Number)
    return isPrivateIpv4Octets(a, b, c)
  }
  if (kind === 6) {
    const g = expandIpv6(ip)
    if (!g) return true
    const allZeroPrefix = g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0
    if (allZeroPrefix && g[5] === 0 && g[6] === 0 && (g[7] === 0 || g[7] === 1)) return true // :: or ::1
    if (allZeroPrefix && g[5] === 0xffff) {
      return isPrivateIpv4Octets(g[6] >> 8, g[6] & 0xff, g[7] >> 8)
    }
    if ((g[0] & 0xfe00) === 0xfc00) return true // fc00::/7 unique local
    if ((g[0] & 0xffc0) === 0xfe80) return true // fe80::/10 link-local
    if ((g[0] & 0xff00) === 0xff00) return true // ff00::/8 multicast
    if (g[0] === 0x0100 && g[1] === 0 && g[2] === 0 && g[3] === 0) return true // 100::/64 discard
    return false
  }
  return true
}

export function isBlockedHostname(rawHost: string): boolean {
  const host = rawHost.replace(/^\[|\]$/g, "").replace(/\.+$/, "").toLowerCase()
  if (!host) return true
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return true
  }
  if (isIP(host) !== 0) return isPrivateIp(host)
  return false
}

export type LookupFn = (hostname: string) => Promise<{ address: string }[]>

const defaultLookup: LookupFn = (hostname) => lookup(hostname, { all: true, verbatim: true })

export async function assertPublicUrl(rawUrl: string, resolveHost: LookupFn = defaultLookup): Promise<URL> {
  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    throw new SafeFetchError("Invalid URL", 400)
  }
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new SafeFetchError("Only http and https URLs are supported", 400)
  }
  if (parsed.username || parsed.password) {
    throw new SafeFetchError("URLs with embedded credentials are not supported", 400)
  }
  const host = parsed.hostname.replace(/^\[|\]$/g, "")
  if (isBlockedHostname(host)) {
    throw new SafeFetchError("Private or local network URLs are not allowed", 400)
  }
  if (isIP(host) === 0) {
    let records: { address: string }[]
    try {
      records = await resolveHost(host)
    } catch {
      throw new SafeFetchError("Could not resolve that website's address", 422)
    }
    if (!records.length || records.some((r) => isPrivateIp(r.address))) {
      throw new SafeFetchError("Private or local network URLs are not allowed", 400)
    }
  }
  return parsed
}

export async function readBoundedText(res: Response, maxBytes = MAX_HTML_BYTES): Promise<string> {
  const lengthHeader = res.headers.get("content-length")
  if (lengthHeader && Number(lengthHeader) > maxBytes) {
    throw new SafeFetchError("That page is too large to import.", 422)
  }
  if (!res.body) return ""

  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (value) {
        total += value.byteLength
        if (total > maxBytes) {
          await reader.cancel().catch(() => {})
          throw new SafeFetchError("That page is too large to import.", 422)
        }
        chunks.push(value)
      }
    }
  } finally {
    reader.releaseLock()
  }

  const merged = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder().decode(merged)
}

export async function fetchPublicHtml(
  rawUrl: string,
  options: { maxBytes?: number; timeoutMs?: number; fetchFn?: typeof fetch; resolveHost?: LookupFn } = {},
): Promise<string> {
  const { maxBytes = MAX_HTML_BYTES, timeoutMs = 15000, fetchFn = fetch, resolveHost = defaultLookup } = options
  const signal = AbortSignal.timeout(timeoutMs)
  let currentUrl = rawUrl

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const validated = await assertPublicUrl(currentUrl, resolveHost)
    const res = await fetchFn(validated.toString(), {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; RecipeImporter/1.0)",
        Accept: "text/html,application/xhtml+xml",
      },
      redirect: "manual",
      signal,
    })

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location")
      if (!location) throw new SafeFetchError("Redirect missing target URL", 422)
      if (hop === MAX_REDIRECTS) throw new SafeFetchError("Too many redirects while loading that page", 422)
      currentUrl = new URL(location, validated).toString()
      continue
    }

    if (!res.ok) {
      throw new SafeFetchError(`Could not fetch that page (${res.status})`, 422)
    }

    const contentType = res.headers.get("content-type") ?? ""
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
      throw new SafeFetchError("URL does not point to an HTML page", 422)
    }

    return readBoundedText(res, maxBytes)
  }

  throw new SafeFetchError("Too many redirects while loading that page", 422)
}
