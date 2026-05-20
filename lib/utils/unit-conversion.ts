// Number pattern: handles "1 1/2", "1/2", "1.5", "1"
const N = "(?:\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d+\\.?\\d*)"

function parseToken(token: string): number {
  const mixed = token.match(/^(\d+)\s+(\d+)\/(\d+)$/)
  if (mixed) return parseInt(mixed[1]) + parseInt(mixed[2]) / parseInt(mixed[3])
  const frac = token.match(/^(\d+)\/(\d+)$/)
  if (frac) return parseInt(frac[1]) / parseInt(frac[2])
  return parseFloat(token)
}

function fmt(n: number): string {
  return Number.isInteger(n) ? n.toString() : parseFloat(n.toFixed(1)).toString()
}

const CONVERSIONS: Array<[RegExp, (n: number) => string]> = [
  // fl oz before oz to avoid partial match
  [new RegExp(`(${N})\\s*fl\\s*oz\\b`, "gi"), (n) => `${fmt(Math.round(n * 30))}ml`],
  [new RegExp(`(${N})\\s*lbs?\\b`, "gi"), (n) => `${fmt(Math.round(n * 454))}g`],
  [new RegExp(`(${N})\\s*oz\\b`, "gi"), (n) => `${fmt(Math.round(n * 28))}g`],
  [new RegExp(`(${N})\\s*cups?\\b`, "gi"), (n) => `${fmt(Math.round(n * 240))}ml`],
  // tbsp before tsp
  [new RegExp(`(${N})\\s*tbsp\\b`, "gi"), (n) => `${fmt(Math.round(n * 15))}ml`],
  [new RegExp(`(${N})\\s*tsp\\b`, "gi"), (n) => `${fmt(Math.round(n * 5))}ml`],
  [new RegExp(`(${N})\\s*pints?\\b`, "gi"), (n) => `${fmt(Math.round(n * 473))}ml`],
]

export function convertToMetric(amount: string): string {
  if (!amount || amount === "as needed" || amount === "to taste") return amount
  let result = amount
  for (const [pattern, convert] of CONVERSIONS) {
    result = result.replace(pattern, (_, num) => convert(parseToken(num.trim())))
  }
  return result
}
