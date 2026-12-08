import { describe, expect, it } from "vitest"
import { categorizeIngredient } from "../lib/utils/categorize"

describe("categorizeIngredient", () => {
  const cases: Array<[string, string]> = [
    ["coconut milk", "cupboard"],
    ["chicken stock", "cupboard"],
    ["chicken thighs", "meat"],
    ["red pepper", "fruit & veg"],
    ["black pepper", "cupboard"],
    ["red pepper flakes", "cupboard"],
    ["garlic cloves", "fruit & veg"],
    ["garlic powder", "cupboard"],
    ["ground ginger", "cupboard"],
    ["fresh ginger", "fruit & veg"],
    ["chopped tomatoes", "cupboard"],
    ["cherry tomatoes", "fruit & veg"],
    ["fish sauce", "cupboard"],
    ["salmon fillets", "meat"],
    ["egg noodles", "cupboard"],
    ["eggs", "dairy"],
    ["peanut butter", "cupboard"],
    ["butter", "dairy"],
    ["breadcrumbs", "cupboard"],
    ["burger buns", "bread"],
    ["frozen peas", "freezer"],
    ["peas", "fruit & veg"],
    ["mayonnaise", "cupboard"],
    ["crème fraîche", "dairy"],
    ["fresh coriander", "fruit & veg"],
    ["ground coriander", "cupboard"],
    ["dried oregano", "cupboard"],
    ["bay leaves", "cupboard"],
    ["olive oil", "cupboard"],
    ["spring onions", "fruit & veg"],
  ]
  for (const [name, category] of cases) it(name, () => expect(categorizeIngredient(name)).toBe(category))
})
