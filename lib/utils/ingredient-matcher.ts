import { categorizeIngredient } from "./categorize"

/**
 * Ingredient matching and normalization utilities
 * Handles variations like "chicken breast" vs "chicken breasts" vs "boneless chicken breast"
 */

// Common ingredient aliases and variations
const INGREDIENT_ALIASES: Record<string, string[]> = {
  "chicken breast": ["chicken breasts", "boneless chicken breast", "boneless skinless chicken breast", "chicken breast fillet", "chicken breast fillets", "skinless chicken breast", "skinless chicken breasts", "diced chicken breast"],
  "chicken thigh": ["chicken thighs", "boneless chicken thigh", "boneless skinless chicken thigh"],
  "ground beef": ["beef mince", "minced beef", "ground beef mince", "lean beef mince", "lean minced beef"],
  "ground turkey": ["turkey mince", "minced turkey"],
  "ground pork": ["pork mince", "minced pork"],
  "tomato": ["tomatoes", "fresh tomato", "fresh tomatoes"],
  "onion": ["onions", "yellow onion", "yellow onions", "brown onion", "brown onions", "white onion", "white onions"],
  "red onion": ["red onions"],
  "garlic": ["garlic cloves", "fresh garlic", "garlic clove"],
  "bell pepper": ["bell peppers", "peppers", "mixed peppers", "capsicum", "sweet pepper", "sweet peppers"],
  "red bell pepper": ["red pepper", "red capsicum", "red bell peppers"],
  "green bell pepper": ["green pepper", "green capsicum", "green bell peppers"],
  "olive oil": ["extra virgin olive oil", "evoo"],
  "vegetable oil": ["veg oil", "cooking oil"],
  "butter": ["unsalted butter", "salted butter"],
  "milk": ["whole milk", "full fat milk", "semi skimmed milk", "2% milk"],
  "cheese": ["cheddar", "cheddar cheese", "shredded cheese", "mature cheddar", "mature cheddar cheese", "strong cheddar", "strong cheddar cheese", "grated cheddar"],
  "parmesan": ["parmesan cheese", "parmigiano", "parmigiano reggiano", "grated parmesan", "hard italian style cheese", "hard italian cheese", "grated hard italian style cheese", "grated hard italian cheese"],
  "mozzarella": ["mozzarella cheese", "fresh mozzarella", "shredded mozzarella"],
  "cream cheese": ["philadelphia", "philly cheese"],
  "sour cream": ["soured cream"],
  "creme fraiche": ["low-fat creme fraiche", "half fat creme fraiche"],
  "greek yogurt": ["greek yoghurt", "nonfat greek yogurt", "0% greek yoghurt", "fat free greek yoghurt"],
  "natural yogurt": ["natural yoghurt", "plain yogurt", "plain yoghurt", "yoghurt", "yogurt"],
  "spring onion": ["spring onions", "green onion", "green onions", "scallion", "scallions"],
  "red chilli": ["red chillies", "red chili", "red chilies", "fresh red chilli", "fresh red chillies"],
  "green chilli": ["green chillies", "green chili", "green chilies"],
  "chilli": ["chillies", "fresh chilli", "fresh chillies", "chili", "chilies"],
  "new potatoes": ["new potato", "baby new potatoes", "baby potatoes"],
  "turmeric": ["ground turmeric", "turmeric powder"],
  "chicken stock": ["organic chicken stock", "chicken broth", "chicken bouillon"],
  "beef stock": ["organic beef stock", "beef broth", "beef bouillon"],
  "heavy cream": ["double cream", "heavy whipping cream", "whipping cream"],
  "pasta": ["dried pasta", "spaghetti", "penne", "fusilli", "rigatoni"],
  "rice": ["white rice", "long grain rice", "long-grain rice", "white long grain rice", "easy cook rice", "basmati rice", "jasmine rice"],
  "potato": ["potatoes", "white potato", "white potatoes"],
  "sweet potato": ["sweet potatoes", "yam", "yams"],
  "carrot": ["carrots"],
  "celery": ["celery stalks", "celery sticks"],
  "broccoli": ["broccoli florets", "broccoli head"],
  "spinach": ["baby spinach", "fresh spinach"],
  "lettuce": ["iceberg lettuce", "romaine lettuce", "cos lettuce", "lettuce leaves"],
  "cucumber": ["cucumbers"],
  "zucchini": ["zucchinis", "courgette", "courgettes", "zucchini / courgette", "courgette / zucchini"],
  "mushroom": ["mushrooms", "button mushrooms", "white mushrooms"],
  "egg": ["eggs", "large egg", "large eggs"],
  "bacon": ["streaky bacon", "bacon rashers", "bacon strips"],
  "sausage": ["sausages", "pork sausage", "pork sausages"],
  "flour": ["plain flour", "all purpose flour", "all-purpose flour", "ap flour"],
  "self raising flour": ["self-raising flour", "self rising flour"],
  "sugar": ["white sugar", "granulated sugar", "caster sugar"],
  "brown sugar": ["light brown sugar", "dark brown sugar"],
  "salt": ["sea salt", "table salt", "kosher salt"],
  "black pepper": ["pepper", "ground black pepper", "cracked black pepper", "freshly cracked black pepper", "freshly ground black pepper", "black pepper powder"],
  "soy sauce": ["soya sauce", "light soy sauce", "dark soy sauce"],
  "worcestershire sauce": ["worcestershire", "lea & perrins"],
  "stock": ["broth", "bouillon"],
      "vegetable stock": ["vegetable broth", "veggie stock", "veggie broth"],
  "tomato paste": ["tomato puree", "tomato concentrate", "double concentrated tomato puree"],
  "canned tomatoes": ["tinned tomatoes", "chopped tomatoes", "diced tomatoes", "crushed tomatoes", "canned chopped tomatoes", "tinned chopped tomatoes"],
  "lemon": ["lemons", "fresh lemon"],
  "lime": ["limes", "fresh lime"],
  "ginger": ["fresh ginger", "ginger root", "root ginger", "fresh root ginger"],
  "cilantro": ["coriander", "fresh cilantro", "fresh coriander", "coriander leaves", "coriander sprigs", "chopped coriander"],
  "parsley": ["fresh parsley", "flat leaf parsley", "italian parsley"],
  "basil": ["fresh basil", "sweet basil", "basil leaves", "fresh basil leaves", "sweet basil leaves"],
  "thyme": ["fresh thyme", "dried thyme", "thyme sprig", "thyme sprigs", "fresh thyme sprigs"],
  "rosemary": ["fresh rosemary", "dried rosemary"],
  "oregano": ["dried oregano", "fresh oregano", "oregano leaves", "fresh oregano leaves"],
  "cumin": ["ground cumin", "cumin powder"],
  "paprika": ["sweet paprika", "smoked paprika"],
  "chili powder": ["chilli powder", "chile powder"],
  "cayenne": ["cayenne pepper", "ground cayenne"],
  "rocket": ["rocket leaves", "wild rocket"],
  "chorizo": ["chorizo sausage", "smoked chorizo sausage", "diced chorizo", "cooking chorizo"],
  "cashew": ["cashews", "cashew nuts", "cashew nut"],
  "kidney bean": ["kidney beans", "red kidney beans"],
  "lemongrass": ["lemongrass stalk", "lemongrass stalks"],
}

// Build reverse lookup map
const ALIAS_TO_CANONICAL: Map<string, string> = new Map()
for (const [canonical, aliases] of Object.entries(INGREDIENT_ALIASES)) {
  ALIAS_TO_CANONICAL.set(canonical.toLowerCase(), canonical.toLowerCase())
  for (const alias of aliases) {
    ALIAS_TO_CANONICAL.set(alias.toLowerCase(), canonical.toLowerCase())
  }
}

// Words that end in s but aren't plurals, and plurals the rules below get wrong
const NOT_PLURAL = new Set(["asparagus", "hummus", "couscous", "jus", "bass", "swiss", "lemongrass", "molasses", "harissa", "series", "species", "citrus", "watercress", "cress", "grass"])
const IRREGULAR: Record<string, string> = { chillies: "chilli", chilies: "chili", leaves: "leaf", loaves: "loaf", halves: "half", knives: "knife" }

/** Singular of one word, cautiously: "noodles" → "noodle", "radishes" → "radish", "berries" → "berry". */
export function singular(word: string): string {
  if (IRREGULAR[word]) return IRREGULAR[word]
  if (NOT_PLURAL.has(word) || word.length <= 3 || /(ss|us)$/.test(word)) return word
  if (/ies$/.test(word)) return word.slice(0, -3) + "y"
  if (/oes$/.test(word)) return word.slice(0, -2)
  if (/(ch|sh|x|z|ss)es$/.test(word)) return word.slice(0, -2)
  if (/s$/.test(word)) return word.slice(0, -1)
  return word
}

/**
 * Normalize an ingredient name to its canonical form
 */
export function normalizeIngredient(ingredient: string): string {
  // "crème fraîche" → "creme fraiche", "purée" → "puree"
  const lower = ingredient
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()

  // Check alias map FIRST so "canned tomatoes" → "canned tomatoes" (its own canonical),
  // not "tomatoes" → "tomato" (which would false-match fresh "tomato").
  const directAlias = ALIAS_TO_CANONICAL.get(lower)
  if (directAlias) return directAlias

  const cleaned = lower
    // Remove common prefixes/suffixes
    .replace(/^(fresh|dried|frozen|canned|tinned|chopped|diced|sliced|minced|ground|grated|shredded)\s+/g, "")
    .replace(/\s+(fresh|dried|frozen|optional|to taste)$/g, "")
    // Remove quantities at the start
    .replace(/^\d+[\s\-]*(?:g|kg|ml|l|oz|lb|cup|cups|tbsp|tsp|tablespoon|teaspoon|bunch|head|clove|cloves)?\s*/i, "")
    .trim()
    // Plural of the last word: "noodles" → "noodle", "chillies" → "chilli"
    .replace(/[a-z]+$/, singular)

  // Check if it matches any known alias
  const canonical = ALIAS_TO_CANONICAL.get(cleaned)
  if (canonical) return canonical

  // Also check with the 's' back for plural forms
  const withS = cleaned + "s"
  const canonicalPlural = ALIAS_TO_CANONICAL.get(withS)
  if (canonicalPlural) return canonicalPlural

  return cleaned
}

/**
 * Check if two ingredient names refer to the same ingredient
 */
export function ingredientsMatch(ingredient1: string, ingredient2: string): boolean {
  return normalizeIngredient(ingredient1) === normalizeIngredient(ingredient2)
}

/**
 * Calculate a similarity score between two ingredient names (0-1)
 * Uses Levenshtein-like approach for fuzzy matching
 */
export function ingredientSimilarity(ingredient1: string, ingredient2: string): number {
  const norm1 = normalizeIngredient(ingredient1)
  const norm2 = normalizeIngredient(ingredient2)

  if (norm1 === norm2) return 1

  // Check if one contains the other
  if (norm1.includes(norm2) || norm2.includes(norm1)) {
    const longer = Math.max(norm1.length, norm2.length)
    const shorter = Math.min(norm1.length, norm2.length)
    return shorter / longer
  }

  // Simple word overlap
  const words1 = new Set(norm1.split(/\s+/))
  const words2 = new Set(norm2.split(/\s+/))
  const intersection = [...words1].filter((w) => words2.has(w))
  const union = new Set([...words1, ...words2])

  return intersection.length / union.size
}

/**
 * Find potential duplicates in a list of ingredients
 * Returns groups of similar ingredients
 */
export function findDuplicateIngredients(ingredients: string[]): Map<string, string[]> {
  const groups = new Map<string, string[]>()
  const processed = new Set<string>()

  for (const ingredient of ingredients) {
    if (processed.has(ingredient.toLowerCase())) continue

    const normalized = normalizeIngredient(ingredient)
    const existing = groups.get(normalized)

    if (existing) {
      existing.push(ingredient)
    } else {
      groups.set(normalized, [ingredient])
    }

    processed.add(ingredient.toLowerCase())
  }

  // Only return groups with actual duplicates
  const duplicates = new Map<string, string[]>()
  for (const [key, values] of groups.entries()) {
    if (values.length > 1) {
      duplicates.set(key, values)
    }
  }

  return duplicates
}

/**
 * Check if a pantry item matches an ingredient (with fuzzy matching)
 */
export function pantryItemMatchesIngredient(pantryItem: string, ingredient: string): boolean {
  const want = ingredientKey(ingredient)
  if (!want) return false
  // "tex-mex / chilli powder", "honey or sugar": either name counts
  const parts = pantryItem.split(/\s+\/\s+|\s+or\s+/)
  // "chicken or vegetable stock" is chicken stock or vegetable stock, not chicken
  if (parts.length === 2 && !parts[0].includes(" ") && parts[1].includes(" ")) {
    parts[0] = `${parts[0]} ${parts[1].split(" ").pop()}`
  }
  const names = [pantryItem, ...parts]
  return names.some((name) => keysMatch(ingredientKey(name), want))
}

// Same key, or one is the other with a word or two more ("chicken stock" and
// "chicken stock cube"). Whole words only, so "pea" doesn't match "pear", and
// a dried or ground spice never stands in for the fresh one.
function keysMatch(a: string, b: string): boolean {
  if (!a || !b) return false
  if (a === b) return true
  const dry = /^(ground|dried) /
  if (dry.test(a) !== dry.test(b)) return false
  const [short, long] = a.length <= b.length ? [a, b] : [b, a]
  const longWords = new Set(long.split(" "))
  if (short.split(" ").every((w) => longWords.has(w))) return short.length / long.length >= 0.7
  return ingredientSimilarity(a, b) >= 0.7 && !a.includes(b) && !b.includes(a)
}

/**
 * Check how many of a recipe's ingredients are available in the pantry
 */
export function getRecipePantryMatch(
  recipeIngredients: string[],
  pantryItems: string[]
): { matched: number; total: number; percentage: number; missingIngredients: string[] } {
  const total = recipeIngredients.length
  let matched = 0
  const missingIngredients: string[] = []

  for (const ingredient of recipeIngredients) {
    const hasMatch = pantryItems.some((pantryItem) => pantryItemMatchesIngredient(pantryItem, ingredient))
    if (hasMatch) {
      matched++
    } else {
      missingIngredients.push(ingredient)
    }
  }

  return {
    matched,
    total,
    percentage: total > 0 ? Math.round((matched / total) * 100) : 0,
    missingIngredients,
  }
}

// Things sold both fresh and as a dried spice or herb. "Ground ginger" must not
// end up on the same line as fresh ginger.
const ALSO_SOLD_FRESH = new Set([
  "ginger", "cilantro", "coriander", "chilli", "chili", "garlic", "parsley", "oregano", "thyme",
  "basil", "rosemary", "mint", "dill", "sage", "onion", "tomato", "mushroom", "chive",
])

// "chicken breast, boneless and skinless" → "chicken breast";
// "garam masala (marinade)" → "garam masala"; "ginger powder" → "ground ginger"
export function ingredientKey(item: string): string {
  const cleaned = item
    .replace(/\([^)]*\)/g, " ")
    .split(",")[0]
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    // Words that describe quality or size, not what to buy
    .replace(/\b(free[- ]range|organic|british|quality|sustainably sourced|ripe|large|medium|small|boneless|skinless|skin[- ]on|good)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim()

  const dried = cleaned.match(/^(ground|dried)\s+(.+)$/) ?? cleaned.match(/^(.+?)\s+(powder)$/)
  if (dried) {
    const [prefix, rest] = dried[2] === "powder" ? ["ground", dried[1]] : [dried[1], dried[2]]
    const base = normalizeIngredient(rest)
    if (ALSO_SOLD_FRESH.has(base)) return `${prefix} ${base}`
  }
  return normalizeIngredient(cleaned)
}

const KIND_WORD = /^(red|green|yellow|orange|white|brown|pork|beef|cumberland|lincolnshire|herby|italian|lean|thick|mild|mature|strong|baby|large|small) /

function withoutKind(key: string): string {
  let k = key
  while (KIND_WORD.test(k)) k = k.replace(KIND_WORD, "")
  return k
}

// "beef or pork mince" is beef mince or pork mince
function alternatives(key: string): string[] {
  const parts = key.split(/ or | \/ /)
  if (parts.length === 1) return [key]
  if (parts.length === 2 && !parts[0].includes(" ") && parts[1].includes(" ")) {
    parts[0] = `${parts[0]} ${parts[1].split(" ").pop()}`
  }
  return parts.map(ingredientKey)
}

/**
 * Whether a product (by ingredient key) is the food a recipe or plan asks for
 * (by ingredient key). Lenient: "red bell pepper" takes mixed peppers,
 * "chicken" takes thighs or breasts, "beef or pork mince" takes either. Other
 * vegetables stay apart: "onion" isn't spring onion.
 */
export function sameFood(wanted: string, product: string): boolean {
  if (!wanted || !product) return false
  if (wanted === product) return true
  const plain = withoutKind(product)
  const productWords = new Set(product.split(" "))
  const productIsMeat = categorizeIngredient(product) === "meat"
  for (const name of alternatives(wanted)) {
    if (name === product || withoutKind(name) === plain) return true
    // A generic meat or fish ("chicken") covers its cuts ("chicken thigh"), not chicken stock
    if (productIsMeat && categorizeIngredient(name) === "meat" && name.split(" ").every((w) => productWords.has(w))) return true
  }
  return false
}
