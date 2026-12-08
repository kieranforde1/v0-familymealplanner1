// Puts an ingredient in a shopping category from its name. Rules are checked
// in order and the first match wins, so specific phrases ("coconut milk",
// "chicken stock", "red pepper") come before the single words they contain
// ("milk", "chicken", "pepper").

export const CATEGORIES = ["fruit & veg", "meat", "dairy", "cupboard", "bread", "freezer"] as const
export type Category = (typeof CATEGORIES)[number]

const RULES: Array<[RegExp, Category]> = [
  // Frozen
  [/\bfrozen\b|ice cream|\bgyoza\b|spring rolls?|oven chips|frozen chips/, "freezer"],

  // Long-life things whose names contain fresh-sounding words
  [/coconut (milk|cream)|evaporated milk|condensed milk|milk powder/, "cupboard"],
  [/\b(stock|broth|bouillon)\b|\bgravy\b|\bjus\b/, "cupboard"],
  [/\b(tinned|canned|tin of|can of)\b|chopped tomatoes|plum tomatoes|passata|tomato (pur[eé]e|paste|ketchup)|ketchup/, "cupboard"],
  [/\b(powder|granules|flakes|dried|ground|seeds?|seasoning|spice|paste|puree|purée|sauce|vinegar|oil|jam|chutney|jelly|pickle[sd]?|mayonnaise|mayo|mustard|syrup|extract|essence)\b/, "cupboard"],
  [/peanut butter|butter ?beans|\b(noodles|pasta|spaghetti|linguine|tagliatelle|rigatoni|fusilli|penne|orzo|rice|couscous|lentils|flour|cornflour|breadcrumbs|panko)\b/, "cupboard"],

  // Fresh peppers before the black pepper rule
  [/\b(bell|red|green|yellow|orange|romano|padron) peppers?\b|\bpeppers\b|\bcapsicum/, "fruit & veg"],
  [/\b(salt|pepper|peppercorns)\b/, "cupboard"],

  // Fresh produce
  [/\b(onions?|shallots?|garlic|ginger|galangal|lemongrass|chill(i|ies|y)|chil(e|i)s?|jalape[nñ]os?|scotch bonnets?)\b/, "fruit & veg"],
  [/\b(potato(es)?|carrots?|parsnips?|swede|celeriac|celery|leeks?|cabbage|kale|spinach|lettuce|rocket|salad|cucumbers?|courgettes?|zucchini|aubergines?|tomato(es)?|mushrooms?|broccoli|cauliflower|beans? sprouts?|beansprouts|bok choy|pak choi|asparagus|fennel|sweetcorn|corn on the cob|peas\b|mange ?tout|sugar snap|green beans|avocados?|slaw)\b/, "fruit & veg"],
  [/\b(apples?|pears?|bananas?|lemons?|limes?|oranges?|berries|strawberr(y|ies)|raspberr(y|ies)|blueberr(y|ies)|grapes?|mango(es)?|pineapple|kiwis?|melon|pomegranate)\b/, "fruit & veg"],
  [/\b(basil|parsley|coriander|cilantro|mint|dill|chives|thyme|rosemary|sage|oregano|tarragon|lime leaves)\b/, "fruit & veg"],

  // Meat and fish
  [/\b(chicken|beef|pork|lamb|turkey|duck|bacon|lardons|sausages?|chorizo|ham|mince|steak|brisket|salmon|tuna|cod|haddock|mackerel|basa|pollock|sea bass|prawns?|shrimp|fish|fillets?)\b/, "meat"],

  // Dairy and eggs
  [/\b(milk|cheese|cheddar|mozzarella|parmesan|feta|halloumi|ricotta|mascarpone|butter|cream|cr[eè]me fra[iî]che|yog(h)?urt|ghee|eggs?)\b/, "dairy"],

  // Bread and pastry
  [/\b(bread|buns?|rolls?|bagels?|tortillas?|wraps?|pittas?|pitas?|naans?|chapatt?is?|ciabatta|baguette|brioche|pastry|lasagne sheets)\b/, "bread"],
]

export function categorizeIngredient(name: string): Category {
  const n = name.toLowerCase()
  for (const [re, category] of RULES) {
    if (re.test(n)) return category
  }
  return "cupboard"
}
