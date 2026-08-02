"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { ArrowLeft, Clock, Users, ChefHat, Timer, Thermometer, Edit } from "@/components/ui/icons"
import { Sparkles } from "@/components/icons"
import { RecipeAiEditSheet } from "@/components/recipe-ai-edit-sheet"
import { convertToMetric } from "@/lib/utils/unit-conversion"
import type { Recipe } from "@/lib/types"

interface CookingViewProps {
  recipe: Recipe
  onClose: () => void
  onEdit?: (recipe: Recipe) => void
  onUpdateRecipe?: (recipeId: string, data: {
    name: string
    cooking_time: number
    image: string
    ingredients: { item: string; amount: string; category: string }[]
    instructions: string[]
  }) => Promise<void>
}

function scaleAmount(amount: string, multiplier: number): string {
  if (!amount) return amount

  // Match numbers (including fractions like 1/2, decimals like 1.5)
  const fractionRegex = /(\d+)\/(\d+)/g
  const numberRegex = /(\d+\.?\d*)/g

  let scaled = amount

  // First handle fractions like "1/2"
  scaled = scaled.replace(fractionRegex, (match, num, denom) => {
    const value = (Number.parseInt(num) / Number.parseInt(denom)) * multiplier
    // Convert back to fraction if it's a simple one
    if (value === 0.25) return "1/4"
    if (value === 0.5) return "1/2"
    if (value === 0.75) return "3/4"
    if (value === 1.5) return "1 1/2"
    if (value === 2.5) return "2 1/2"
    if (Number.isInteger(value)) return value.toString()
    return value.toFixed(1).replace(/\.0$/, "")
  })

  // Then handle regular numbers
  scaled = scaled.replace(numberRegex, (match) => {
    // Skip if this number was part of a fraction we already processed
    const value = Number.parseFloat(match) * multiplier
    if (Number.isInteger(value)) return value.toString()
    return value.toFixed(1).replace(/\.0$/, "")
  })

  return scaled
}


export function CookingView({ recipe, onClose, onEdit, onUpdateRecipe }: CookingViewProps) {
  const [checkedIngredients, setCheckedIngredients] = useState<Set<number>>(new Set())
  const basePortions = recipe.servings ?? 4
  const [portions, setPortions] = useState(basePortions)
  const [useMetric, setUseMetric] = useState(true)
  const [aiEditOpen, setAiEditOpen] = useState(false)

  const toggleIngredient = (index: number) => {
    const newChecked = new Set(checkedIngredients)
    if (newChecked.has(index)) {
      newChecked.delete(index)
    } else {
      newChecked.add(index)
    }
    setCheckedIngredients(newChecked)
  }

  const getStepIcon = (instruction: string) => {
    if (!instruction || typeof instruction !== "string") {
      return <ChefHat size={18} className="text-secondary" />
    }
    if (instruction.toLowerCase().includes("timer") || instruction.toLowerCase().includes("minute")) {
      return <Timer size={18} className="text-secondary" />
    }
    if (instruction.toLowerCase().includes("heat") || instruction.toLowerCase().includes("temperature")) {
      return <Thermometer size={18} className="text-secondary" />
    }
    return <ChefHat size={18} className="text-secondary" />
  }

  return (
    <>
    {onUpdateRecipe && (
      <RecipeAiEditSheet
        recipe={recipe}
        open={aiEditOpen}
        onOpenChange={setAiEditOpen}
        onSave={async (id, data) => {
          await onUpdateRecipe(id, data)
          // Reflect changes live in this view — parent will pass updated recipe
        }}
      />
    )}
    <div className="fixed inset-0 bg-background z-50 overflow-auto">
      <div className="sticky top-0 bg-gradient-to-b from-primary to-primary/90 text-primary-foreground shadow-lg z-10">
        <div className="container mx-auto px-4 sm:px-6 py-3 sm:py-4">
          <div className="flex items-center justify-between">
            <Button
              variant="ghost"
              size="sm"
              onClick={onClose}
              className="text-primary-foreground hover:bg-primary-foreground/10 h-8"
            >
              <ArrowLeft size={16} className="mr-1" />
              Back
            </Button>
            <div className="text-center flex-1 mx-4">
              <h1 className="text-2xl sm:text-3xl font-serif font-bold text-balance leading-tight">
                {recipe.image} {recipe.name}
              </h1>
              <div className="flex items-center justify-center gap-3 mt-0.5 text-primary-foreground/80 flex-wrap">
                <div className="flex items-center gap-1">
                  <Clock size={14} />
                  <span className="text-xs">{recipe.cooking_time} min</span>
                </div>
                <div className="flex items-center gap-1">
                  <Users size={14} />
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4].map((num) => (
                      <button
                        key={num}
                        onClick={() => setPortions(num)}
                        className={`w-5 h-5 text-xs rounded-full transition-colors ${
                          portions === num
                            ? "bg-primary-foreground text-primary font-bold"
                            : "bg-primary-foreground/20 hover:bg-primary-foreground/30"
                        }`}
                      >
                        {num}
                      </button>
                    ))}
                  </div>
                </div>
                {recipe.calories_per_portion != null && (
                  <span className="text-xs text-primary-foreground/70">
                    ~{Math.round((recipe.calories_per_portion * portions) / basePortions / 10) * 10} kcal
                  </span>
                )}
              </div>
            </div>
            <div className="flex gap-1">
              {onUpdateRecipe && (
                <Button
                  size="sm"
                  onClick={() => setAiEditOpen(true)}
                  className="bg-accent text-accent-foreground hover:bg-accent/90 border-0 h-8 px-2.5 gap-1.5 shadow-sm"
                  title="Edit with AI"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span className="text-xs font-medium hidden sm:inline">AI Edit</span>
                </Button>
              )}
              {onEdit && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onEdit(recipe)}
                  className="text-primary-foreground hover:bg-primary-foreground/10 h-8 w-8 p-0"
                  title="Edit recipe"
                >
                  <Edit size={16} />
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 sm:px-6 py-6 sm:py-8 max-w-6xl">
        <div className="grid lg:grid-cols-3 gap-6 lg:gap-8">
          <div className="lg:col-span-1">
            <Card className="bg-card sticky top-14">
              <CardContent className="p-4 sm:p-5">
                <div className="flex items-center justify-between pb-3 mb-1 border-b border-border">
                  <h2 className="font-serif text-xl font-bold text-card-foreground">Ingredients</h2>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setUseMetric(!useMetric)}
                      className="text-xs px-1.5 py-0.5 rounded border border-border hover:bg-muted transition-colors text-muted-foreground"
                      title="Toggle units"
                    >
                      {useMetric ? "g/ml" : "oz/cup"}
                    </button>
                    <Badge variant="secondary" className="text-xs">
                      {portions} {portions === 1 ? "portion" : "portions"}
                    </Badge>
                  </div>
                </div>
                <div className="divide-y divide-border/60">
                  {recipe.ingredients.map((ingredient, index) => {
                    const multiplier = portions / basePortions
                    const scaledAmount = useMetric
                      ? convertToMetric(scaleAmount(ingredient.amount, multiplier))
                      : scaleAmount(ingredient.amount, multiplier)

                    return (
                      <div key={index} className="flex items-start gap-3 py-2.5">
                        <Checkbox
                          id={`ingredient-${index}`}
                          checked={checkedIngredients.has(index)}
                          onCheckedChange={() => toggleIngredient(index)}
                          className="mt-1 h-4 w-4 flex-shrink-0"
                        />
                        <label
                          htmlFor={`ingredient-${index}`}
                          className={`flex-1 flex items-baseline justify-between gap-3 text-[15px] leading-relaxed cursor-pointer ${
                            checkedIngredients.has(index)
                              ? "line-through text-muted-foreground"
                              : "text-card-foreground"
                          }`}
                        >
                          <span>{ingredient.item}</span>
                          <span className="text-muted-foreground text-sm tabular-nums whitespace-nowrap">
                            {scaledAmount}
                          </span>
                        </label>
                      </div>
                    )
                  })}
                </div>
                <div className="mt-1 pt-3 border-t border-border">
                  <div className="text-xs text-muted-foreground">
                    {checkedIngredients.size} of {recipe.ingredients.length} checked
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-2">
            <div className="space-y-3">
              <h2 className="font-serif text-xl font-bold">Instructions</h2>

              <div className="space-y-3">
                {recipe.instructions.map((instructionObj, index) => (
                  <Card key={index} className="border border-border">
                    <CardContent className="p-4 sm:p-5">
                      <div className="flex items-start gap-3">
                        {getStepIcon(instructionObj.instruction)}
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1.5">
                            <Badge variant="secondary" className="text-xs px-2 py-0.5 h-5">
                              Step {index + 1}
                            </Badge>
                          </div>
                          <p className="text-base leading-relaxed text-pretty text-card-foreground">
                            {instructionObj.instruction}
                          </p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    </>
  )
}
