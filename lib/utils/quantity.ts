// Turns free-text ingredient amounts ("2 tbsp", "1 x 400g tin", "3, crushed",
// "to taste") into numbers that can be added up and compared with pack sizes.
//
// Everything is reduced to one of three units:
//   g     mass
//   ml    volume (treated as 1 g = 1 ml when the two have to be mixed)
//   each  a count of something: an onion, a clove, a tin. `countUnit` says what.

export type BaseUnit = "g" | "ml" | "each"

export interface Quantity {
  qty: number
  unit: BaseUnit
  // For "each": what is being counted ("clove", "tin", "bunch"…). Plain "each" when nothing is named.
  countUnit?: string
  // True when a conversion guessed (tbsp → ml, pinch, handful…).
  approx?: boolean
}

const UNICODE_FRACTIONS: Record<string, number> = {
  "½": 0.5,
  "⅓": 1 / 3,
  "⅔": 2 / 3,
  "¼": 0.25,
  "¾": 0.75,
  "⅕": 0.2,
  "⅛": 0.125,
}

// Amounts that mean "you need some, but no particular amount".
const UNQUANTIFIED =
  /^(to taste|to serve.*|to garnish|to mix|as needed|as required|optional|for (frying|serving|greasing|garnish).*|splash|a splash|drizzle|a drizzle|some|a few|few|handful|a handful|a small handful|small handful.*|pinch|a pinch)$/i

const MASS_VOLUME: Array<[RegExp, BaseUnit, number, boolean?]> = [
  [/^(kg|kgs|kilo|kilos|kilograms?)$/i, "g", 1000],
  [/^(g|gr|grams?|gm)$/i, "g", 1],
  [/^(mg)$/i, "g", 0.001],
  [/^(l|ltr|litres?|liters?)$/i, "ml", 1000],
  [/^(cl)$/i, "ml", 10],
  [/^(ml|millilitres?|milliliters?)$/i, "ml", 1],
  [/^(tbsp|tbsps|tablespoons?|tbs|tbl)$/i, "ml", 15, true],
  [/^(tsp|tsps|teaspoons?|tap)$/i, "ml", 5, true],
  [/^(dessertspoons?|dsp)$/i, "ml", 10, true],
  [/^(cups?)$/i, "ml", 240, true],
  [/^(pinch(es)?)$/i, "g", 0.5, true],
  [/^(dash(es)?)$/i, "ml", 1, true],
  [/^(drops?)$/i, "ml", 0.05, true],
  [/^(oz)$/i, "g", 28, true],
  [/^(lbs?|pounds?)$/i, "g", 454, true],
]

// Words that count things. Mapped to a singular name.
const COUNT_WORDS: Record<string, string> = {
  each: "each",
  x: "each",
  clove: "clove",
  cloves: "clove",
  tin: "tin",
  tins: "tin",
  can: "tin",
  cans: "tin",
  jar: "jar",
  jars: "jar",
  carton: "carton",
  cartons: "carton",
  sachet: "sachet",
  sachets: "sachet",
  pack: "pack",
  packs: "pack",
  packet: "pack",
  packets: "pack",
  bunch: "bunch",
  bunches: "bunch",
  handful: "handful",
  handfuls: "handful",
  sprig: "sprig",
  sprigs: "sprig",
  slice: "slice",
  slices: "slice",
  rasher: "rasher",
  rashers: "rasher",
  stalk: "stalk",
  stalks: "stalk",
  stick: "stick",
  sticks: "stick",
  leaf: "leaf",
  leaves: "leaf",
  head: "head",
  heads: "head",
  bulb: "bulb",
  bulbs: "bulb",
  nest: "nest",
  nests: "nest",
  cube: "cube",
  cubes: "cube",
  knob: "knob",
  knobs: "knob",
  piece: "piece",
  pieces: "piece",
  fillet: "fillet",
  fillets: "fillet",
  ball: "ball",
  balls: "ball",
}

// Size words just describe the thing being counted.
const SIZE_WORDS = /^(small|medium|large|big|heaped|level|thumb-?size(d)?|thumb|whole|ripe)$/i

const NUMBER_RE = /^(\d+(?:\.\d+)?)(?:\s*-\s*(\d+(?:\.\d+)?))?/

function replaceUnicodeFractions(text: string): string {
  // "1½" → "1 0.5" is wrong; turn it into "1.5". A lone "½" → "0.5".
  return text.replace(/(\d+)?\s*([½⅓⅔¼¾⅕⅛])/g, (_, whole: string | undefined, frac: string) => {
    const value = (whole ? parseInt(whole, 10) : 0) + UNICODE_FRACTIONS[frac]
    return String(Math.round(value * 1000) / 1000)
  })
}

function replaceAsciiFractions(text: string): string {
  // "2 1/2" → "2.5", "1/2" → "0.5"
  return text
    .replace(/(\d+)\s+(\d+)\/(\d+)/g, (_, w, n, d) => String(parseInt(w, 10) + parseInt(n, 10) / parseInt(d, 10)))
    .replace(/(\d+)\/(\d+)/g, (_, n, d) => String(Math.round((parseInt(n, 10) / parseInt(d, 10)) * 1000) / 1000))
}

function normaliseText(amount: string): string {
  // En and em dashes in ranges ("1–2") read like hyphens
  let text = amount.toLowerCase().trim().replace(/[–—]/g, "-")
  text = replaceUnicodeFractions(text)
  text = replaceAsciiFractions(text)
  text = text.replace(/\ba\s+(bunch|handful|knob|pinch|tin|jar|can|sprig|clove)/g, "1 $1")
  text = text.replace(/\b(optional|approx\.?|about|roughly|around)\b/g, " ")
  return text.replace(/\s+/g, " ").trim()
}

// Parses one simple piece such as "400g", "2 tbsp", "3 large", "2".
function parseSimple(text: string): Quantity | null {
  const t = text.trim()
  if (!t) return null

  const num = t.match(NUMBER_RE)
  if (!num) {
    // Unit with no number: "pinch", "handful", "knob"
    const word = t.split(" ")[0]
    for (const [re, unit, factor] of MASS_VOLUME) {
      if (re.test(word)) return { qty: factor, unit, approx: true }
    }
    if (COUNT_WORDS[word]) return { qty: 1, unit: "each", countUnit: COUNT_WORDS[word], approx: true }
    return null
  }

  // A range like "50-70" uses the upper end: better to have a little extra.
  const qty = parseFloat(num[2] ?? num[1])
  let rest = t.slice(num[0].length).trim()

  // "2 x 400g" style: count times size
  const times = rest.match(/^x\s*(.+)$/)
  if (times) {
    const inner = parseSimple(times[1])
    if (inner) return { ...inner, qty: inner.qty * qty }
    return { qty, unit: "each" }
  }

  if (!rest) return { qty, unit: "each", countUnit: "each" }

  // Units can be glued to the number ("400g") or separated ("400 g").
  // Size words come first: "3 large", "1 thumb-size piece", "1⅓ heaped tbsp"
  const words = rest.split(" ")
  let i = 0
  while (i < words.length - 1 && SIZE_WORDS.test(words[i])) i++
  const first = words[i] ?? ""
  for (const [re, unit, factor, approx] of MASS_VOLUME) {
    if (re.test(first)) return { qty: qty * factor, unit, ...(approx ? { approx } : {}) }
  }

  // A length ("5 cm piece" of ginger, "3 cm knob") is one piece, not five
  if (/^(cm|mm|inch|inches|in)$/.test(first)) {
    return { qty: 1, unit: "each", countUnit: COUNT_WORDS[words[i + 1] ?? ""] ?? "piece", approx: true }
  }

  if (COUNT_WORDS[first]) return { qty, unit: "each", countUnit: COUNT_WORDS[first] }

  // Number followed by something else ("4 leaves" handled above; "8 chicken thighs") is a count
  return { qty, unit: "each", countUnit: "each" }
}

/**
 * Parse a recipe amount into a quantity.
 * Returns null when the amount carries no quantity ("to taste", "optional", "").
 */
export function parseQuantity(amount: string | null | undefined): Quantity | null {
  if (!amount) return null
  let text = normaliseText(amount)
  if (!text || UNQUANTIFIED.test(text)) return null

  // A weight or volume in brackets is the most precise thing there:
  // "2 (320g)", "1 large bulb (320g)", "1 carton (400 g)", "½ a bunch (15g)"
  const bracket = text.match(/\(([^)]*)\)/)
  if (bracket) {
    const inner = parseSimple(bracket[1])
    if (inner && inner.unit !== "each") {
      // "1 x (400g)" or "2 (320g)": the bracket usually gives the total
      return inner
    }
    text = text.replace(bracket[0], " ").replace(/\s+/g, " ").trim()
  }

  // Drop preparation notes after a comma: "3, crushed", "1 large, sliced"
  text = text.split(",")[0].trim()

  // "75 ml + 2 tbsp"
  if (text.includes("+")) {
    const parts = text.split("+").map((p) => parseSimple(p))
    if (parts.every((p): p is Quantity => p !== null)) {
      const summed = parts.reduce<Quantity | null>((acc, p) => (acc ? addQuantities(acc, p) : p), null)
      if (summed) return summed
    }
  }

  // "425 g tin" — weight then a count word: the weight wins
  return parseSimple(text)
}

/** Adds two quantities if they can be combined, else returns null. */
export function addQuantities(a: Quantity, b: Quantity): Quantity | null {
  if (a.unit === "each" || b.unit === "each") {
    if (a.unit === "each" && b.unit === "each" && (a.countUnit ?? "each") === (b.countUnit ?? "each")) {
      return { qty: a.qty + b.qty, unit: "each", countUnit: a.countUnit ?? "each", approx: a.approx || b.approx || undefined }
    }
    return null
  }
  if (a.unit === b.unit) {
    return { qty: a.qty + b.qty, unit: a.unit, approx: a.approx || b.approx || undefined }
  }
  // g + ml: treat 1 ml as 1 g. Good enough to size a pack.
  return { qty: a.qty + b.qty, unit: "g", approx: true }
}

/** Multiply a quantity (for scaling servings). */
export function scaleQuantity(q: Quantity, factor: number): Quantity {
  return { ...q, qty: q.qty * factor }
}

function round(n: number): string {
  if (n >= 100) return String(Math.round(n))
  if (n >= 10) return String(Math.round(n * 10) / 10)
  return String(Math.round(n * 100) / 100)
}

/** Human-readable form: "550 g", "1.2 kg", "3 cloves", "2". */
export function formatQuantity(q: Quantity): string {
  if (q.unit === "g") return q.qty >= 1000 ? `${round(q.qty / 1000)} kg` : `${round(q.qty)} g`
  if (q.unit === "ml") return q.qty >= 1000 ? `${round(q.qty / 1000)} l` : `${round(q.qty)} ml`
  const name = q.countUnit && q.countUnit !== "each" ? q.countUnit : ""
  if (!name) return round(q.qty)
  const plural = q.qty === 1 ? name : name.endsWith("ch") || name.endsWith("sh") ? `${name}es` : name === "leaf" ? "leaves" : `${name}s`
  return `${round(q.qty)} ${plural}`
}

// Rough weights for counted things, used when a recipe says "2 onions" and the
// shop sells onions by the kilo. Keyed by canonical ingredient name (see
// ingredient-matcher.ts) or by count unit. Grams per one.
const WEIGHT_BY_INGREDIENT: Record<string, number> = {
  onion: 150,
  "red onion": 150,
  shallot: 30,
  garlic: 50, // a bulb; cloves use the "clove" count unit
  carrot: 80,
  potato: 175,
  "sweet potato": 200,
  tomato: 85,
  "cherry tomato": 15,
  "bell pepper": 160,
  "red bell pepper": 160,
  "green bell pepper": 160,
  pepper: 160,
  courgette: 200,
  zucchini: 200,
  aubergine: 250,
  leek: 200,
  cucumber: 300,
  "baby cucumber": 100,
  celery: 40, // per stick
  lemon: 100,
  lime: 70,
  apple: 150,
  banana: 120,
  avocado: 170,
  mushroom: 20,
  ginger: 15, // a thumb
  "chicken breast": 150,
  "chicken thigh": 100,
  egg: 60,
  chilli: 10,
  "red chilli": 10,
  "spring onion": 15,
  "baby gem lettuce": 90,
  lettuce: 400,
  broccoli: 350,
  cauliflower: 600,
  cabbage: 800,
  "red cabbage": 800,
  fennel: 250,
  "salmon fillet": 125,
  sausage: 65,
}

const WEIGHT_BY_COUNT_UNIT: Record<string, number> = {
  clove: 5,
  tin: 400,
  carton: 400,
  jar: 300,
  bunch: 30,
  handful: 10,
  sprig: 1,
  leaf: 0.5,
  slice: 20,
  rasher: 25,
  stalk: 40,
  stick: 40,
  knob: 15,
  cube: 10,
  nest: 60,
  sachet: 30,
  piece: 15,
  bulb: 50,
  head: 400,
  fillet: 125,
}

/**
 * When an amount is a bare number ("3") but the ingredient name names the
 * thing counted ("garlic cloves", "celery sticks"), returns that count unit.
 */
export function countUnitFromName(name: string): string | null {
  for (const word of name.toLowerCase().split(/[^a-z]+/)) {
    const unit = COUNT_WORDS[word]
    if (unit && unit !== "each" && unit !== "x") return unit
  }
  return null
}

/** Grams for one counted unit of an ingredient, if known. */
export function gramsPerEach(ingredientKey: string, countUnit = "each"): number | null {
  if (countUnit !== "each" && countUnit !== "piece" && WEIGHT_BY_COUNT_UNIT[countUnit] !== undefined) {
    // "2 cloves" of garlic: per clove, whatever the ingredient
    return WEIGHT_BY_COUNT_UNIT[countUnit]
  }
  const key = ingredientKey.toLowerCase()
  if (WEIGHT_BY_INGREDIENT[key] !== undefined) return WEIGHT_BY_INGREDIENT[key]
  // Try the last word: "brown onion" → "onion"
  const last = key.split(" ").pop() ?? key
  if (WEIGHT_BY_INGREDIENT[last] !== undefined) return WEIGHT_BY_INGREDIENT[last]
  if (WEIGHT_BY_COUNT_UNIT[countUnit] !== undefined) return WEIGHT_BY_COUNT_UNIT[countUnit]
  return null
}

/**
 * Convert a quantity to another base unit, using 1 g = 1 ml and the
 * per-item weights above. Returns null if it can't be done.
 */
export function convertQuantity(q: Quantity, to: BaseUnit, ingredientKey: string): Quantity | null {
  if (q.unit === to) {
    if (to !== "each" || (q.countUnit ?? "each") === "each") return q
    // "6 cloves" when the shop counts bulbs: go through grams
    const per = gramsPerEach(ingredientKey, q.countUnit)
    const target = gramsPerEach(ingredientKey)
    if (per === null || target === null) return null
    return { qty: (q.qty * per) / target, unit: "each", countUnit: "each", approx: true }
  }
  if (q.unit !== "each" && to !== "each") return { qty: q.qty, unit: to, approx: true }
  if (q.unit === "each") {
    const grams = gramsPerEach(ingredientKey, q.countUnit)
    if (grams === null) return null
    return { qty: q.qty * grams, unit: to, approx: true }
  }
  // g/ml → each
  const grams = gramsPerEach(ingredientKey)
  if (grams === null) return null
  return { qty: q.qty / grams, unit: "each", countUnit: "each", approx: true }
}
