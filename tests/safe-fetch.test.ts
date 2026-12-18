import { describe, expect, it } from "vitest"
import {
  assertPublicUrl,
  fetchPublicHtml,
  isBlockedHostname,
  isPrivateIp,
  readBoundedText,
  SafeFetchError,
} from "../lib/utils/safe-fetch"

describe("safe-fetch URL and SSRF guards", () => {
  it("detects private, loopback, link-local, and mapped IPv4/IPv6 addresses", () => {
    expect(isPrivateIp("127.0.0.1")).toBe(true)
    expect(isPrivateIp("10.0.0.5")).toBe(true)
    expect(isPrivateIp("169.254.169.254")).toBe(true)
    expect(isPrivateIp("172.16.0.1")).toBe(true)
    expect(isPrivateIp("192.168.1.10")).toBe(true)
    expect(isPrivateIp("100.64.1.1")).toBe(true)
    expect(isPrivateIp("::1")).toBe(true)
    expect(isPrivateIp("fe80::1")).toBe(true)
    expect(isPrivateIp("fd00::1234")).toBe(true)
    expect(isPrivateIp("::ffff:127.0.0.1")).toBe(true)
    expect(isPrivateIp("::ffff:169.254.169.254")).toBe(true)

    expect(isPrivateIp("93.184.216.34")).toBe(false)
    expect(isPrivateIp("172.32.0.1")).toBe(false)
    expect(isPrivateIp("2606:2800:220:1:248:1893:25c8:1946")).toBe(false)
  })

  it("blocks localhost and internal suffixes", () => {
    expect(isBlockedHostname("localhost")).toBe(true)
    expect(isBlockedHostname("api.localhost.")).toBe(true)
    expect(isBlockedHostname("nas.local")).toBe(true)
    expect(isBlockedHostname("metadata.internal")).toBe(true)
    expect(isBlockedHostname("bbcgoodfood.com")).toBe(false)
  })

  it("rejects DNS records resolving to private IPs and redirects to internal hosts", async () => {
    await expect(
      assertPublicUrl("https://evil.example/recipe", async () => [{ address: "169.254.169.254" }]),
    ).rejects.toThrow(SafeFetchError)

    const fakeFetch: typeof fetch = async (input) => {
      const url = String(input)
      if (url.startsWith("https://recipes.example/")) {
        return new Response(null, {
          status: 302,
          headers: { location: "http://127.0.0.1:3000/secret" },
        })
      }
      return new Response("<html>ok</html>", { status: 200, headers: { "content-type": "text/html" } })
    }

    await expect(
      fetchPublicHtml("https://recipes.example/pasta", {
        fetchFn: fakeFetch,
        resolveHost: async () => [{ address: "93.184.216.34" }],
      }),
    ).rejects.toThrow(/Private or local network URLs/)
  })

  it("enforces max byte limit when reading HTML responses", async () => {
    const oversized = new Response("a".repeat(2048), {
      status: 200,
      headers: { "content-type": "text/html" },
    })
    await expect(readBoundedText(oversized, 1024)).rejects.toThrow(/too large/)

    const ok = new Response("<html><body>Pasta</body></html>", {
      status: 200,
      headers: { "content-type": "text/html" },
    })
    expect(await readBoundedText(ok, 1024)).toContain("Pasta")
  })
})
