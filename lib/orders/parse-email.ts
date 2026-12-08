// Reads Ocado order emails: confirmations (and their changes), the delivery-day
// email, and the receipt. Works on the HTML body or a plain-text body.
// Addresses and card details are never returned.

export type EmailKind = "confirmation" | "changes" | "delivery" | "receipt" | "cancelled" | "other"

export interface ParsedLine {
  name: string
  quantity: number
  // Line total, in pence
  pricePence: number
  substitute?: boolean
}

export interface ParsedReturn {
  name: string
  quantity: number
  unitPricePence: number
}

export interface ParsedEmail {
  kind: EmailKind
  // YYYY-MM-DD
  deliveryDate: string | null
  slot: string | null
  // "Order reference" in confirmations
  confirmationRef: string | null
  // Order number in delivery-day emails and receipts
  orderNo: string | null
  lines: ParsedLine[]
  returns: ParsedReturn[]
  subtotalPence: number | null
  savingsPence: number | null
  totalPence: number | null
  finalTotalPence: number | null
  // Problems that mean the email can't be used
  problems: string[]
  // Things that look off but don't stop it being used
  warnings: string[]
}

export function emailKind(subject: string): EmailKind {
  const s = subject.toLowerCase()
  if (s.includes("cancel")) return "cancelled"
  if (s.includes("confirmation of your order changes")) return "changes"
  if (s.includes("confirmation of your order")) return "confirmation"
  if (s.includes("upcoming ocado delivery")) return "delivery"
  if (s.includes("receipt")) return "receipt"
  return "other"
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  pound: "£",
  rsquo: "’",
  lsquo: "‘",
  ndash: "–",
  mdash: "—",
  bull: "•",
  hellip: "…",
}

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : m
    }
    return ENTITIES[e.toLowerCase()] ?? m
  })
}

/** Turns an email body into lines of text, one table cell or paragraph per line. */
export function bodyToLines(body: string): string[] {
  let text = body
  if (/<(table|td|div|p|br)\b/i.test(body)) {
    text = body
      .replace(/<(style|script|head)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(td|th|tr|p|div|li|h[1-6]|table)>/gi, "\n")
      .replace(/<[^>]+>/g, "")
    text = decodeEntities(text)
  }
  return text
    .split(/\n|\|/)
    .map((l) => l.replace(/[* ]/g, " ").replace(/\s+/g, " ").trim())
    .filter((l) => l && !/^-{3,}$/.test(l))
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"]

/** "29 September 2026" (optionally after a weekday) → "2026-09-29" */
export function parseDate(s: string): string | null {
  const m = s.match(/(\d{1,2})(?:st|nd|rd|th)? ([A-Za-z]+),? (\d{4})/)
  if (!m) return null
  const month = MONTHS.indexOf(m[2].toLowerCase())
  if (month < 0) return null
  return `${m[3]}-${String(month + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`
}

/** Date in the UK on the given instant, as YYYY-MM-DD */
export function ukDate(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(iso),
  )
}

function pence(s: string): number {
  return Math.round(parseFloat(s.replace(/[£,\s]/g, "")) * 100)
}

const PRICE = /^-?£\s?\d[\d,]*\.\d{2}$/

function amountAfter(text: string, label: RegExp): number | null {
  const m = text.match(new RegExp(label.source + String.raw`:?\s*(-?)£\s?(\d[\d,]*\.\d{2})`, "i"))
  return m ? pence(m[2]) : null
}

/** Reads the "Product | Qty | Price" table, including "Item substitutes" rows. */
function productTable(lines: string[]): ParsedLine[] {
  const out: ParsedLine[] = []
  const start = lines.findIndex(
    (l, i) => /^product$/i.test(l) && /^(qty|quantity)$/i.test(lines[i + 1] ?? "") && /^price/i.test(lines[i + 2] ?? ""),
  )
  if (start < 0) return out
  let substitute = false
  let i = start + 3
  while (i < lines.length) {
    const [name, qty, price] = [lines[i], lines[i + 1], lines[i + 2]]
    if (/^item substitutes$/i.test(name)) {
      substitute = true
      i++
      continue
    }
    if (/^\d+$/.test(qty ?? "") && PRICE.test(price ?? "")) {
      out.push({ name, quantity: Number(qty), pricePence: pence(price), ...(substitute ? { substitute: true } : {}) })
      i += 3
      continue
    }
    break
  }
  return out
}

/** Reads "1 x Name = £3.90" lines under "Product returns/unavailable items". Prices there are per item. */
function receiptReturns(lines: string[]): ParsedReturn[] {
  const out: ParsedReturn[] = []
  const start = lines.findIndex((l) => /returns\/unavailable items/i.test(l))
  if (start < 0) return out
  for (let i = start + 1; i < lines.length; i++) {
    const l = lines[i]
    if (/^adjustments$/i.test(l) || /^total doorstep returns/i.test(l)) break
    const m = l.match(/^(\d+) x (.+?)(?: = (£\s?\d[\d,]*\.\d{2}))?$/)
    if (!m) continue
    // Substitutes handed back weren't charged, so they cost nothing
    const unpaid = /no payment was taken/i.test(lines[i - 1] ?? "")
    out.push({ name: m[2].trim(), quantity: Number(m[1]), unitPricePence: m[3] && !unpaid ? pence(m[3]) : 0 })
  }
  return out
}

export function parseOcadoEmail(subject: string, body: string, sentAt: string): ParsedEmail {
  const kind = emailKind(subject)
  const lines = bodyToLines(body)
  const text = lines.join("\n")
  const result: ParsedEmail = {
    kind,
    deliveryDate: null,
    slot: null,
    confirmationRef: null,
    orderNo: null,
    lines: [],
    returns: [],
    subtotalPence: null,
    savingsPence: null,
    totalPence: null,
    finalTotalPence: null,
    problems: [],
    warnings: [],
  }

  if (kind === "confirmation" || kind === "changes" || kind === "cancelled") {
    const date = text.match(/Delivery date:\s*([^\n]*?\d{4})/i) ?? text.match(/order for ([^\n]*?\d{4})/i)
    result.deliveryDate = date ? parseDate(date[1]) : null
    result.slot = text.match(/Delivery time:\s*Between ([\d:apm]+) and ([\d:apm]+)/i)?.slice(1, 3).join(" - ") ?? null
    result.confirmationRef = text.match(/Order reference:\s*(\d{6,})/i)?.[1] ?? null
    result.subtotalPence = amountAfter(text, /Sub total(?: \(estimated\))?/)
    result.totalPence = amountAfter(text, /\bTotal \(estimated\)/)
    if (kind !== "cancelled") {
      result.lines = productTable(lines)
      if (!result.deliveryDate) result.problems.push("No delivery date")
    }
  } else if (kind === "delivery") {
    result.deliveryDate = ukDate(sentAt)
    result.orderNo = text.match(/receipt for order (\d{6,})/i)?.[1] ?? null
    result.slot = text.match(/delivering your ([\d:apm]+ - [\d:apm]+) order/i)?.[1] ?? null
    result.lines = productTable(lines)
    result.subtotalPence = amountAfter(text, /Sub total/)
    const offers = amountAfter(text, /Offers savings/) ?? 0
    const voucher = amountAfter(text, /Voucher Saving/) ?? 0
    result.savingsPence = offers + voucher || null
    result.totalPence = amountAfter(text, /(?<!Sub )\bTotal/)
  } else if (kind === "receipt") {
    result.orderNo = text.match(/Order no:\s*(\d{6,})/i)?.[1] ?? null
    const slot = text.match(/Slot:\s*([^\n]*?\d{4}), ([\d:apm]+)/i)
    result.deliveryDate = slot ? parseDate(slot[1]) : null
    result.returns = receiptReturns(lines)
    result.totalPence = amountAfter(text, /Original order total =?/)
    result.finalTotalPence = amountAfter(text, /New order total =?/)
    if (!result.deliveryDate && !result.orderNo) result.problems.push("No order number or delivery date")
  }

  if ((kind === "confirmation" || kind === "changes" || kind === "delivery") && result.lines.length === 0) {
    result.problems.push("No products found")
  }
  // The products should add up to the sub total (the delivery email's sub total is before offers)
  if (result.lines.length && result.subtotalPence !== null && kind !== "delivery") {
    const sum = result.lines.reduce((a, l) => a + l.pricePence, 0)
    if (Math.abs(sum - result.subtotalPence) > 5) {
      result.warnings.push(`Products add up to ${sum}p but the sub total is ${result.subtotalPence}p`)
    }
  }
  return result
}
