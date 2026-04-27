import type { Ingredient } from "@/lib/types"

export function suggestEmojiFromIngredients(ingredients: Ingredient[]): string {
  if (!ingredients || ingredients.length === 0) {
    return "🥘"
  }

  const ingredientNames = ingredients.map((ing) => ing.item.toLowerCase()).join(" ")

  // Check for specific proteins and main ingredients
  // Chicken
  if (ingredientNames.includes("chicken")) {
    return "🍗"
  }

  // Beef
  if (ingredientNames.includes("beef") || ingredientNames.includes("steak") || ingredientNames.includes("brisket")) {
    return "🥩"
  }

  // Pork
  if (ingredientNames.includes("pork") || ingredientNames.includes("bacon") || ingredientNames.includes("ham")) {
    return "🥓"
  }

  // Fish and seafood
  if (
    ingredientNames.includes("salmon") ||
    ingredientNames.includes("tuna") ||
    ingredientNames.includes("cod") ||
    ingredientNames.includes("fish")
  ) {
    return "🐟"
  }

  if (ingredientNames.includes("shrimp") || ingredientNames.includes("prawn")) {
    return "🍤"
  }

  if (ingredientNames.includes("crab") || ingredientNames.includes("lobster")) {
    return "🦀"
  }

  // Pasta
  if (
    ingredientNames.includes("pasta") ||
    ingredientNames.includes("spaghetti") ||
    ingredientNames.includes("penne") ||
    ingredientNames.includes("linguine") ||
    ingredientNames.includes("noodle")
  ) {
    return "🍝"
  }

  // Rice
  if (ingredientNames.includes("rice")) {
    return "🍚"
  }

  // Eggs
  if (ingredientNames.includes("egg")) {
    return "🍳"
  }

  // Vegetables (if no protein found)
  if (
    ingredientNames.includes("broccoli") ||
    ingredientNames.includes("carrot") ||
    ingredientNames.includes("pepper") ||
    ingredientNames.includes("tomato") ||
    ingredientNames.includes("lettuce")
  ) {
    return "🥗"
  }

  // Bread-based
  if (ingredientNames.includes("bread") || ingredientNames.includes("bun")) {
    return "🥪"
  }

  // Cheese/dairy heavy
  if (ingredientNames.includes("cheese") && ingredients.length < 8) {
    return "🧀"
  }

  // Default fallback
  return "🥘"
}

export function suggestEmojiForRecipe(recipeName: string, ingredients?: Ingredient[]): string {
  // First try to get emoji from ingredients if available
  if (ingredients && ingredients.length > 0) {
    const ingredientEmoji = suggestEmojiFromIngredients(ingredients)
    // Only use ingredient-based emoji if it's not the default
    if (ingredientEmoji !== "🥘") {
      return ingredientEmoji
    }
  }

  // Fall back to name-based detection
  const name = recipeName.toLowerCase()

  // Pasta and noodles
  if (
    name.includes("pasta") ||
    name.includes("spaghetti") ||
    name.includes("linguine") ||
    name.includes("penne") ||
    name.includes("fettuccine") ||
    name.includes("macaroni") ||
    name.includes("lasagna") ||
    name.includes("ravioli")
  ) {
    return "🍝"
  }

  // Pizza
  if (name.includes("pizza") || name.includes("margherita") || name.includes("pepperoni")) {
    return "🍕"
  }

  // Salads
  if (
    name.includes("salad") ||
    name.includes("caesar") ||
    name.includes("greek salad") ||
    name.includes("coleslaw") ||
    name.includes("waldorf")
  ) {
    return "🥗"
  }

  // Soups and stews
  if (
    name.includes("soup") ||
    name.includes("stew") ||
    name.includes("chowder") ||
    name.includes("bisque") ||
    name.includes("broth") ||
    name.includes("minestrone") ||
    name.includes("tomato soup") ||
    name.includes("chicken soup")
  ) {
    return "🍲"
  }

  // Curry and stews
  if (
    name.includes("curry") ||
    name.includes("tikka") ||
    name.includes("masala") ||
    name.includes("dal") ||
    name.includes("korma") ||
    name.includes("vindaloo")
  ) {
    return "🍛"
  }

  // Asian noodles and ramen
  if (
    name.includes("ramen") ||
    name.includes("pho") ||
    name.includes("udon") ||
    name.includes("pad thai") ||
    name.includes("lo mein") ||
    name.includes("chow mein")
  ) {
    return "🍜"
  }

  // Tacos and Mexican
  if (
    name.includes("taco") ||
    name.includes("burrito") ||
    name.includes("quesadilla") ||
    name.includes("enchilada") ||
    name.includes("fajita") ||
    name.includes("nachos")
  ) {
    return "🌮"
  }

  // Sandwiches and wraps
  if (
    name.includes("sandwich") ||
    name.includes("wrap") ||
    name.includes("panini") ||
    name.includes("sub") ||
    name.includes("hoagie") ||
    name.includes("club sandwich")
  ) {
    return "🥪"
  }

  // Burgers
  if (name.includes("burger") || name.includes("hamburger") || name.includes("cheeseburger")) {
    return "🍔"
  }

  // Chicken dishes
  if (
    name.includes("chicken") ||
    name.includes("poultry") ||
    name.includes("wings") ||
    name.includes("drumstick") ||
    name.includes("breast") ||
    name.includes("thigh")
  ) {
    return "🍗"
  }

  // Beef and steak
  if (
    name.includes("steak") ||
    name.includes("beef") ||
    name.includes("ribeye") ||
    name.includes("sirloin") ||
    name.includes("filet") ||
    name.includes("brisket")
  ) {
    return "🥩"
  }

  // Seafood
  if (
    name.includes("fish") ||
    name.includes("salmon") ||
    name.includes("tuna") ||
    name.includes("cod") ||
    name.includes("halibut") ||
    name.includes("trout")
  ) {
    return "🐟"
  }

  if (name.includes("shrimp") || name.includes("prawn")) {
    return "🍤"
  }

  if (name.includes("crab") || name.includes("lobster")) {
    return "🦀"
  }

  // Sushi and Japanese
  if (
    name.includes("sushi") ||
    name.includes("sashimi") ||
    name.includes("maki") ||
    name.includes("california roll") ||
    name.includes("tempura")
  ) {
    return "🍣"
  }

  // Eggs and breakfast
  if (
    name.includes("egg") ||
    name.includes("omelet") ||
    name.includes("scrambled") ||
    name.includes("fried egg") ||
    name.includes("benedict") ||
    name.includes("frittata")
  ) {
    return "🍳"
  }

  if (name.includes("pancake") || name.includes("waffle") || name.includes("french toast")) {
    return "🥞"
  }

  // Rice dishes
  if (
    name.includes("rice") ||
    name.includes("risotto") ||
    name.includes("pilaf") ||
    name.includes("fried rice") ||
    name.includes("paella") ||
    name.includes("biryani")
  ) {
    return "🍛"
  }

  // Desserts
  if (
    name.includes("cake") ||
    name.includes("chocolate cake") ||
    name.includes("cheesecake") ||
    name.includes("carrot cake") ||
    name.includes("red velvet")
  ) {
    return "🍰"
  }

  if (name.includes("cookie") || name.includes("biscuit") || name.includes("chocolate chip")) {
    return "🍪"
  }

  if (name.includes("pie") || name.includes("apple pie") || name.includes("pumpkin pie")) {
    return "🥧"
  }

  if (name.includes("ice cream") || name.includes("gelato") || name.includes("sorbet")) {
    return "🍨"
  }

  // Hot pot and casseroles
  if (
    name.includes("casserole") ||
    name.includes("hot pot") ||
    name.includes("pot roast") ||
    name.includes("one pot") ||
    name.includes("dutch oven")
  ) {
    return "🥘"
  }

  // Bread and baked goods
  if (
    name.includes("bread") ||
    name.includes("toast") ||
    name.includes("bagel") ||
    name.includes("muffin") ||
    name.includes("croissant")
  ) {
    return "🍞"
  }

  // Default fallback - use a general cooking emoji
  return "🥘"
}
