const CATEGORIES = ["fruit & veg", "meat", "dairy", "cupboard", "bread", "freezer"] as const

import { convertToMetric } from "./unit-conversion"

// Common ingredient mappings to categories
const INGREDIENT_CATEGORY_MAP: Record<string, string> = {
  // Fruit & Veg
  onion: "fruit & veg",
  garlic: "fruit & veg",
  tomato: "fruit & veg",
  potato: "fruit & veg",
  carrot: "fruit & veg",
  pepper: "fruit & veg",
  mushroom: "fruit & veg",
  spinach: "fruit & veg",
  lettuce: "fruit & veg",
  cucumber: "fruit & veg",
  apple: "fruit & veg",
  banana: "fruit & veg",
  lemon: "fruit & veg",
  lime: "fruit & veg",
  ginger: "fruit & veg",
  basil: "fruit & veg",
  parsley: "fruit & veg",
  cilantro: "fruit & veg",
  broccoli: "fruit & veg",
  cauliflower: "fruit & veg",

  // Meat
  chicken: "meat",
  beef: "meat",
  pork: "meat",
  lamb: "meat",
  turkey: "meat",
  bacon: "meat",
  sausage: "meat",
  ham: "meat",
  salmon: "meat",
  tuna: "meat",
  shrimp: "meat",
  fish: "meat",

  // Dairy
  milk: "dairy",
  cheese: "dairy",
  butter: "dairy",
  cream: "dairy",
  yogurt: "dairy",
  egg: "dairy",
  mozzarella: "dairy",
  parmesan: "dairy",
  cheddar: "dairy",

  // Cupboard
  oil: "cupboard",
  salt: "cupboard",
  pepper: "cupboard",
  sugar: "cupboard",
  flour: "cupboard",
  rice: "cupboard",
  pasta: "cupboard",
  spaghetti: "cupboard",
  sauce: "cupboard",
  vinegar: "cupboard",
  honey: "cupboard",
  spice: "cupboard",
  herb: "cupboard",
  stock: "cupboard",
  broth: "cupboard",

  // Bread
  bread: "bread",
  bun: "bread",
  roll: "bread",
  bagel: "bread",
  tortilla: "bread",
  pita: "bread",
  dough: "bread",

  // Freezer
  "ice cream": "freezer",
  "frozen peas": "freezer",
  "frozen corn": "freezer",
  "frozen berries": "freezer",
}

function categorizeIngredient(ingredient: string): string {
  const lowerIngredient = ingredient.toLowerCase()

  // Check for exact matches first
  for (const [key, category] of Object.entries(INGREDIENT_CATEGORY_MAP)) {
    if (lowerIngredient.includes(key)) {
      return category
    }
  }

  // Default to cupboard if no match found
  return "cupboard"
}

function extractBasicIngredient(fullIngredient: string): string {
  // Remove common descriptive words and cooking instructions
  const ingredient = fullIngredient
    .replace(/\b(rashers?|slices?|pieces?|strips?)\s+/gi, "") // Remove portion descriptors
    .replace(/\b(dry\s+cured|smoked|fresh|frozen|canned|chopped|diced|sliced|grated|minced)\s+/gi, "") // Remove preparation descriptors
    .replace(/\b(mature|aged|extra\s+virgin|organic|free\s+range)\s+/gi, "") // Remove quality descriptors
    .replace(/,\s*(grated|chopped|diced|sliced|minced|finely\s+chopped).*$/gi, "") // Remove trailing preparation instructions
    .replace(/\s*$$[^)]*$$.*$/g, "") // Remove parenthetical information and everything after
    .trim()

  // Handle "or" alternatives - keep both options
  if (ingredient.includes(" or ")) {
    const parts = ingredient.split(" or ")
    return parts.map((part) => part.trim()).join(" or ")
  }

  return ingredient
}

function extractQuantityAndIngredient(fullText: string): { amount: string; item: string } {
  // Enhanced regex to capture quantities with units including grams
  const quantityPatterns = [
    // Pattern for "115g (4 oz) mature Cheddar cheese, grated" -> "115 g mature Cheddar cheese"
    /^(\d+)\s*g\s*(?:$$[^)]*$$)?\s*(.+)$/i,
    // Pattern for other measurements
    /^([0-9½¼¾⅓⅔⅛⅜⅝⅞\s/-]+(?:cup|cups|tbsp|tsp|oz|lb|lbs|kg|ml|l|litre|litres|pint|pints|piece|pieces|clove|cloves|can|cans|bottle|bottles|package|packages|slice|slices|bunch|bunches|head|heads)\s*(?:of\s+)?)(.+)$/i,
    // Pattern for simple numbers
    /^([0-9½¼¾⅓⅔⅛⅜⅝⅞\s/-]+)\s+(.+)$/,
  ]

  for (const pattern of quantityPatterns) {
    const match = fullText.match(pattern)
    if (match) {
      let amount = match[1].trim()
      let item = match[2].trim()

      // Special handling for grams - ensure proper spacing
      if (pattern === quantityPatterns[0]) {
        amount = amount + " g"
      }

      // Extract basic form of ingredient
      item = extractBasicIngredient(item)

      return { amount, item }
    }
  }

  return {
    amount: "",
    item: extractBasicIngredient(fullText),
  }
}

function looksLikeInstruction(text: string): boolean {
  const instructionKeywords = [
    "heat",
    "cook",
    "add",
    "mix",
    "stir",
    "combine",
    "place",
    "put",
    "remove",
    "season",
    "serve",
    "garnish",
    "preheat",
    "bake",
    "fry",
    "boil",
    "simmer",
    "whisk",
    "beat",
    "fold",
    "pour",
    "drain",
    "rinse",
    "wash",
    "chop",
    "dice",
    "slice",
    "mince",
    "grate",
    "blend",
    "process",
    "marinate",
    "chill",
    "freeze",
    "meanwhile",
    "then",
    "next",
    "finally",
    "once",
    "when",
    "until",
    "while",
    "transfer",
    "set aside",
    "let",
    "allow",
    "continue",
    "repeat",
    "adjust",
  ]

  const lowerText = text.toLowerCase()

  // Check for instruction patterns
  if (text.match(/^\d+\./)) return true // Numbered steps
  if (instructionKeywords.some((keyword) => lowerText.startsWith(keyword))) return true // Check if line starts with instruction word
  if (text.length > 50 && (lowerText.includes("until") || lowerText.includes("for") || lowerText.includes("minutes")))
    return true
  if (text.match(/^[A-Z][^.]*\.(.*\.)*$/)) return true // Complete sentences
  if (lowerText.includes("degrees") || lowerText.includes("°")) return true // Temperature instructions

  return false
}

export function parseRecipeText(text: string): {
  name: string
  cooking_time: number
  servings: number
  ingredients: { item: string; amount: string; category: string }[]
  instructions: string[]
} {
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)

  let name = "Imported Recipe"
  let cooking_time = 30
  let servings = 4
  const ingredients: { item: string; amount: string; category: string }[] = []
  const instructions: string[] = []

  let currentSection = "none"

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const lowerLine = line.toLowerCase()

    // Try to extract recipe name from first line or title-like lines
    if (i === 0 || lowerLine.includes("recipe") || lowerLine.includes("title")) {
      if (!lowerLine.includes("ingredient") && !lowerLine.includes("instruction") && !lowerLine.includes("step")) {
        name = line
          .replace(/recipe:?/gi, "")
          .replace(/title:?/gi, "")
          .replace(/^#+\s*/, "") // strip markdown headings
          .trim()
        continue
      }
    }

    // Extract cooking time only from dedicated metadata lines, not from step text.
    // Prioritise explicit labels; fall back to any time mention only before sections start.
    const isMetadataLine =
      currentSection === "none" &&
      !looksLikeInstruction(line) &&
      (lowerLine.includes("time") ||
        lowerLine.includes("cook") ||
        lowerLine.includes("prep") ||
        lowerLine.includes("total") ||
        lowerLine.includes("ready") ||
        lowerLine.includes("duration"))
    const hasExplicitTimeLabel = /(?:cooking|cook|prep|total|ready in|duration)\s*(?:time)?\s*:?\s*(\d+)\s*(min|minute|hour|hr)/i.test(line)

    if (hasExplicitTimeLabel) {
      const m = line.match(/(?:cooking|cook|prep|total|ready in|duration)\s*(?:time)?\s*:?\s*(\d+)\s*(min|minute|hour|hr)/i)!
      const time = Number.parseInt(m[1])
      cooking_time = m[2].toLowerCase().startsWith("h") ? time * 60 : time
    } else if (isMetadataLine) {
      const timeMatch = line.match(/(\d+)\s*(min|minute|hour|hr)/i)
      if (timeMatch) {
        const time = Number.parseInt(timeMatch[1])
        cooking_time = timeMatch[2].toLowerCase().startsWith("h") ? time * 60 : time
      }
    }

    // Try to extract servings
    const servingsMatch = line.match(/(?:serves?|servings?(?:\s*:)?|makes?|portions?(?:\s*:)?)\s*(\d+)/i)
    if (servingsMatch) {
      servings = Number.parseInt(servingsMatch[1])
    }

    // Detect sections
    if (lowerLine.match(/^#+\s*ingredient/) || lowerLine === "ingredients" || lowerLine.startsWith("ingredients:")) {
      currentSection = "ingredients"
      continue
    } else if (
      lowerLine.match(/^#+\s*(instruction|method|step|direction|how to|notes?)/) ||
      lowerLine === "instructions" ||
      lowerLine === "method" ||
      lowerLine.startsWith("steps:")
    ) {
      currentSection = "instructions"
      continue
    } else if (lowerLine.includes("ingredient")) {
      currentSection = "ingredients"
      continue
    } else if (lowerLine.includes("instruction") || lowerLine.includes("method") || lowerLine.includes("step")) {
      currentSection = "instructions"
      continue
    }

    const isLikelyIngredient =
      !looksLikeInstruction(line) &&
      (line.match(/^\d+/) || // Starts with number
        line.includes("cup") ||
        line.includes("tbsp") ||
        line.includes("tsp") ||
        line.includes("oz") ||
        line.includes("lb") ||
        line.match(/\d+\s*g\b/) ||
        line.length < 50) // Short lines are more likely ingredients

    if (currentSection === "ingredients" || (currentSection === "none" && isLikelyIngredient)) {
      // Strip only bullet/dash markers and numbered list prefixes — NOT bare leading digits
      // (those are part of quantities like "21 oz" or "3 tbsp")
      const cleanLine = line
        .replace(/^[-•]\s*/, "")      // strip "- " or "• "
        .replace(/^\d+\.\s+/, "")     // strip "1. " numbered list markers
        .trim()
      if (cleanLine) {
        const { amount, item } = extractQuantityAndIngredient(cleanLine)
        const category = categorizeIngredient(item)
        ingredients.push({
          item,
          amount: convertToMetric(amount) || "as needed",
          category,
        })
      }
    } else if (currentSection === "instructions" || (currentSection === "none" && looksLikeInstruction(line))) {
      const instruction = line
        .replace(/^\d+\.\s*/, "")
        .replace(/^[-•]\s*/, "")
        .trim()
      if (instruction.length > 10) {
        instructions.push(instruction)
      }
    }
  }

  // If no ingredients or instructions found, try a more lenient approach
  if (ingredients.length === 0 && instructions.length === 0) {
    lines.forEach((line) => {
      if (line.length > 20 && !line.toLowerCase().includes(name.toLowerCase())) {
        instructions.push(line)
      }
    })
  }

  return {
    name: name || "Imported Recipe",
    cooking_time: cooking_time || 30,
    servings,
    ingredients:
      ingredients.length > 0 ? ingredients : [{ item: "See instructions", amount: "as needed", category: "cupboard" }],
    instructions: instructions.length > 0 ? instructions : ["Follow the original recipe instructions."],
  }
}

export function parseRecipeJSON(jsonString: string): {
  name: string
  cooking_time: number
  servings: number
  ingredients: { item: string; amount: string; category: string }[]
  instructions: string[]
} {
  try {
    const data = JSON.parse(jsonString)

    const name = data.name || data.title || "Imported Recipe"
    const cooking_time = data.cooking_time || data.cookingTime || data.prep_time || data.prepTime || 30
    const servings = data.servings || data.serves || data.portions || 4

    let ingredients: { item: string; amount: string; category: string }[] = []
    if (data.ingredients && Array.isArray(data.ingredients)) {
      ingredients = data.ingredients.map((ing: any) => {
        if (typeof ing === "string") {
          // Parse string ingredient
          const parsed = parseRecipeText(`Ingredients:\n${ing}`)
          return parsed.ingredients[0] || { item: ing, amount: "to taste", category: "cupboard" }
        } else if (typeof ing === "object") {
          return {
            item: ing.item || ing.name || ing.ingredient || "Unknown ingredient",
            amount: convertToMetric(ing.amount || ing.quantity || "to taste"),
            category: ing.category || categorizeIngredient(ing.item || ing.name || ing.ingredient || ""),
          }
        }
        return { item: "Unknown ingredient", amount: "to taste", category: "cupboard" }
      })
    }

    let instructions: string[] = []
    if (data.instructions && Array.isArray(data.instructions)) {
      instructions = data.instructions.map((inst: any) => {
        if (typeof inst === "string") {
          return inst
        } else if (typeof inst === "object") {
          return inst.instruction || inst.step || inst.text || "See original recipe"
        }
        return "See original recipe"
      })
    } else if (data.method && Array.isArray(data.method)) {
      instructions = data.method
    } else if (data.steps && Array.isArray(data.steps)) {
      instructions = data.steps
    }

    return {
      name,
      cooking_time: Number.parseInt(cooking_time.toString()) || 30,
      servings: Number.parseInt(servings.toString()) || 4,
      ingredients:
        ingredients.length > 0
          ? ingredients
          : [{ item: "See instructions", amount: "as needed", category: "cupboard" }],
      instructions: instructions.length > 0 ? instructions : ["Follow the original recipe instructions."],
    }
  } catch (error) {
    throw new Error("Invalid JSON format")
  }
}
