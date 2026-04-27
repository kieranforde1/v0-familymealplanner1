export function isSlowCookerRecipe(recipe: { instructions: { instruction: string }[] }): boolean {
  const slowCookerKeywords = [
    "slow cooker",
    "crock pot",
    "crockpot",
    "cook on low",
    "cook on high",
    "slow cook",
    "hours on low",
    "hours on high",
    "set slow cooker",
    "in slow cooker",
    "slow cooking",
  ]

  const allInstructions = recipe.instructions.map((inst) => inst.instruction.toLowerCase()).join(" ")

  return slowCookerKeywords.some((keyword) => allInstructions.includes(keyword))
}

export function getRecipeEmoji(recipeName: string): string {
  const name = recipeName.toLowerCase()

  // Specific dish patterns
  if (name.includes("pizza")) return "🍕"
  if (name.includes("burger")) return "🍔"
  if (name.includes("taco") || name.includes("burrito")) return "🌮"
  if (name.includes("sushi") || name.includes("sashimi")) return "🍣"
  if (name.includes("ramen") || name.includes("noodle")) return "🍜"
  if (name.includes("pasta") || name.includes("spaghetti") || name.includes("lasagna")) return "🍝"
  if (name.includes("curry")) return "🍛"
  if (name.includes("stew") || name.includes("casserole")) return "🍲"
  if (name.includes("soup")) return "🥣"
  if (name.includes("salad")) return "🥗"
  if (name.includes("sandwich") || name.includes("sub")) return "🥪"
  if (name.includes("hot dog")) return "🌭"
  if (name.includes("fries") || name.includes("chips")) return "🍟"
  if (name.includes("rice")) return "🍚"
  if (name.includes("bread") || name.includes("toast")) return "🍞"
  if (name.includes("pancake") || name.includes("waffle")) return "🥞"
  if (name.includes("bacon")) return "🥓"
  if (name.includes("egg")) return "🍳"
  if (name.includes("croissant")) return "🥐"
  if (name.includes("bagel")) return "🥯"
  if (name.includes("pretzel")) return "🥨"
  if (name.includes("dumpling") || name.includes("gyoza")) return "🥟"
  if (name.includes("fortune cookie")) return "🥠"
  if (name.includes("takeout") || name.includes("take out")) return "🥡"
  if (name.includes("oyster")) return "🦪"
  if (name.includes("falafel")) return "🧆"
  if (name.includes("waffle")) return "🧇"
  if (name.includes("butter")) return "🧈"
  if (name.includes("garlic")) return "🧄"
  if (name.includes("onion")) return "🧅"

  // Proteins
  if (name.includes("steak") || name.includes("beef")) return "🥩"
  if (name.includes("chicken") || name.includes("poultry")) return "🍗"
  if (name.includes("fish") || name.includes("salmon") || name.includes("tuna")) return "🐟"
  if (name.includes("shrimp") || name.includes("prawn")) return "🍤"
  if (name.includes("lobster")) return "🦞"
  if (name.includes("crab")) return "🦀"
  if (name.includes("squid") || name.includes("calamari")) return "🦑"
  if (name.includes("pork") || name.includes("ham")) return "🥓"
  if (name.includes("turkey")) return "🦃"

  // Vegetables & Fruits
  if (name.includes("tomato")) return "🍅"
  if (name.includes("eggplant") || name.includes("aubergine")) return "🍆"
  if (name.includes("corn")) return "🌽"
  if (name.includes("pepper") || name.includes("chili")) return "🌶️"
  if (name.includes("cucumber")) return "🥒"
  if (name.includes("broccoli")) return "🥦"
  if (name.includes("mushroom")) return "🍄"
  if (name.includes("peanut")) return "🥜"
  if (name.includes("chestnut")) return "🌰"
  if (name.includes("carrot")) return "🥕"
  if (name.includes("potato")) return "🥔"
  if (name.includes("avocado")) return "🥑"
  if (name.includes("apple")) return "🍎"
  if (name.includes("orange")) return "🍊"
  if (name.includes("lemon")) return "🍋"
  if (name.includes("banana")) return "🍌"
  if (name.includes("watermelon")) return "🍉"
  if (name.includes("grape")) return "🍇"
  if (name.includes("strawberry")) return "🍓"
  if (name.includes("cherry")) return "🍒"
  if (name.includes("peach")) return "🍑"
  if (name.includes("mango")) return "🥭"
  if (name.includes("pineapple")) return "🍍"
  if (name.includes("coconut")) return "🥥"
  if (name.includes("kiwi")) return "🥝"

  // Desserts & Sweets
  if (name.includes("cake")) return "🍰"
  if (name.includes("cupcake")) return "🧁"
  if (name.includes("pie")) return "🥧"
  if (name.includes("cookie")) return "🍪"
  if (name.includes("chocolate")) return "🍫"
  if (name.includes("candy")) return "🍬"
  if (name.includes("lollipop")) return "🍭"
  if (name.includes("donut") || name.includes("doughnut")) return "🍩"
  if (name.includes("ice cream") || name.includes("gelato")) return "🍨"
  if (name.includes("shaved ice")) return "🍧"
  if (name.includes("pudding") || name.includes("custard")) return "🍮"
  if (name.includes("honey")) return "🍯"

  // Drinks
  if (name.includes("coffee") || name.includes("espresso")) return "☕"
  if (name.includes("tea")) return "🍵"
  if (name.includes("smoothie") || name.includes("juice")) return "🥤"
  if (name.includes("milk")) return "🥛"
  if (name.includes("wine")) return "🍷"
  if (name.includes("beer")) return "🍺"
  if (name.includes("cocktail")) return "🍹"

  // Cheese & Dairy
  if (name.includes("cheese")) return "🧀"

  // Cooking methods
  if (name.includes("bbq") || name.includes("barbecue") || name.includes("grilled")) return "🍖"
  if (name.includes("roast")) return "🍗"
  if (name.includes("fried")) return "🍤"
  if (name.includes("baked")) return "🥖"

  // Meal types
  if (name.includes("breakfast")) return "🍳"
  if (name.includes("brunch")) return "🥐"
  if (name.includes("lunch")) return "🥪"
  if (name.includes("dinner")) return "🍽️"
  if (name.includes("snack")) return "🍿"
  if (name.includes("appetizer")) return "🥟"
  if (name.includes("dessert")) return "🍰"

  // Cuisines
  if (name.includes("italian")) return "🍝"
  if (name.includes("mexican")) return "🌮"
  if (name.includes("chinese")) return "🥡"
  if (name.includes("japanese")) return "🍱"
  if (name.includes("indian")) return "🍛"
  if (name.includes("french")) return "🥐"
  if (name.includes("american")) return "🍔"

  // Default fallback
  return "🍽️"
}
