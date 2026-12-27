"use client"

import type React from "react"
import { EmojiPicker } from "@/components/emoji-picker"
import { useState, useEffect } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Plus, Trash2, GripVertical } from "@/components/icons"
import type { Recipe } from "@/lib/types"
import { suggestEmojiForRecipe } from "@/lib/utils/emoji-suggestions"
import { MEAL_SLOTS, MEAL_SLOT_LABEL } from "@/lib/meals"

interface EditRecipeDialogProps {
  recipe: Recipe
  onUpdateRecipe: (
    recipeId: string,
    recipeData: {
      name: string
      cooking_time: number
      meal_types?: string[]
      image: string
      ingredients: { item: string; amount: string; category: string }[]
      instructions: string[]
    },
  ) => Promise<void>
  trigger?: React.ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

export function EditRecipeDialog({
  recipe,
  onUpdateRecipe,
  trigger,
  open: externalOpen,
  onOpenChange,
}: EditRecipeDialogProps) {
  const [internalOpen, setInternalOpen] = useState(false)
  const open = externalOpen !== undefined ? externalOpen : internalOpen
  const setOpen = onOpenChange || setInternalOpen

  const [name, setName] = useState(recipe.name)
  const [cookingTime, setCookingTime] = useState(recipe.cooking_time.toString())
  const [mealTypes, setMealTypes] = useState<string[]>(recipe.meal_types?.length ? recipe.meal_types : ["dinner"])
  const [image, setImage] = useState(recipe.image)
  const [ingredients, setIngredients] = useState(
    recipe.ingredients.map((ing) => ({
      item: ing.item,
      amount: ing.amount,
      category: ing.category,
    })),
  )
  const [instructions, setInstructions] = useState(recipe.instructions.map((inst) => inst.instruction))
  const [loading, setLoading] = useState(false)
  const [draggedInstructionIndex, setDraggedInstructionIndex] = useState<number | null>(null)

  useEffect(() => {
    setName(recipe.name)
    setCookingTime(recipe.cooking_time.toString())
    setMealTypes(recipe.meal_types?.length ? recipe.meal_types : ["dinner"])
    setImage(recipe.image)
    setIngredients(
      recipe.ingredients.map((ing) => ({
        item: ing.item,
        amount: ing.amount,
        category: ing.category,
      })),
    )
    setInstructions(recipe.instructions.map((inst) => inst.instruction))
  }, [recipe])

  const addIngredient = () => {
    setIngredients([...ingredients, { item: "", amount: "", category: "cupboard" }])
  }

  const removeIngredient = (index: number) => {
    if (index < 0 || index >= ingredients.length) {
      return
    }
    const updatedIngredients = ingredients.filter((_, i) => i !== index)
    setIngredients(updatedIngredients)
  }

  const updateIngredient = (index: number, field: string, value: string) => {
    const updated = [...ingredients]
    updated[index] = { ...updated[index], [field]: value }
    setIngredients(updated)
  }

  const addInstruction = () => {
    setInstructions([...instructions, ""])
  }

  const removeInstruction = (index: number) => {
    setInstructions(instructions.filter((_, i) => i !== index))
  }

  const updateInstruction = (index: number, value: string) => {
    const updated = [...instructions]
    updated[index] = value
    setInstructions(updated)
  }

  const handleDragStart = (index: number) => {
    setDraggedInstructionIndex(index)
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
  }

  const handleDrop = (targetIndex: number) => {
    if (draggedInstructionIndex === null || draggedInstructionIndex === targetIndex) return

    const newInstructions = [...instructions]
    const [draggedItem] = newInstructions.splice(draggedInstructionIndex, 1)
    newInstructions.splice(targetIndex, 0, draggedItem)

    setInstructions(newInstructions)
    setDraggedInstructionIndex(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    // Simple meals (a sandwich, yoghurt and fruit) can have ingredients and no method
    if (!name.trim() || ingredients.length === 0) return

    setLoading(true)
    try {
      await onUpdateRecipe(recipe.id, {
        name: name.trim(),
        cooking_time: Number.parseInt(cookingTime) || 30,
        meal_types: mealTypes.length ? mealTypes : ["dinner"],
        image,
        ingredients: ingredients.filter((ing) => ing.item.trim()),
        instructions: instructions.filter((inst) => inst.trim()),
      })
      setOpen(false)
    } catch (error) {
      console.error("Failed to update recipe:", error)
    } finally {
      setLoading(false)
    }
  }

  const handleNameChange = (newName: string) => {
    setName(newName)
    if (newName.length >= 3 && newName !== recipe.name) {
      const suggestedEmoji = suggestEmojiForRecipe(newName)
      setImage(suggestedEmoji)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit Recipe</DialogTitle>
          <DialogDescription>
            Modify the recipe details, ingredients, and instructions below. Drag to reorder steps.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="name">Recipe Name</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="Enter recipe name"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cooking-time">Cooking Time (minutes)</Label>
              <Input
                id="cooking-time"
                type="number"
                value={cookingTime}
                onChange={(e) => setCookingTime(e.target.value)}
                placeholder="30"
                min="1"
                required
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Good for</Label>
            <div className="flex flex-wrap gap-2">
              {MEAL_SLOTS.map((slot) => {
                const on = mealTypes.includes(slot)
                return (
                  <Button
                    key={slot}
                    type="button"
                    size="sm"
                    variant={on ? "default" : "outline"}
                    className="h-7 text-xs"
                    onClick={() => setMealTypes(on ? mealTypes.filter((t) => t !== slot) : [...mealTypes, slot])}
                  >
                    {MEAL_SLOT_LABEL[slot]}
                  </Button>
                )
              })}
            </div>
          </div>

          <EmojiPicker value={image} onChange={setImage} label="Emoji/Image" />

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <Label>Ingredients</Label>
              <Button type="button" onClick={addIngredient} size="sm" variant="outline">
                <Plus className="h-4 w-4 mr-1" />
                Add Ingredient
              </Button>
            </div>
            <div className="space-y-2">
              {ingredients.map((ingredient, index) => (
                <div key={index} className="flex gap-2 items-end">
                  <div className="flex-1">
                    <Input
                      value={ingredient.item}
                      onChange={(e) => updateIngredient(index, "item", e.target.value)}
                      placeholder="Ingredient name"
                    />
                  </div>
                  <div className="w-24">
                    <Input
                      value={ingredient.amount}
                      onChange={(e) => updateIngredient(index, "amount", e.target.value)}
                      placeholder="Amount"
                    />
                  </div>
                  <div className="w-32">
                    <Select
                      value={ingredient.category}
                      onValueChange={(value) => updateIngredient(index, "category", value)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="fruit & veg">Fruit & veg</SelectItem>
                        <SelectItem value="meat">Meat</SelectItem>
                        <SelectItem value="dairy">Dairy</SelectItem>
                        <SelectItem value="cupboard">Cupboard</SelectItem>
                        <SelectItem value="bread">Bread</SelectItem>
                        <SelectItem value="freezer">Freezer</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Button type="button" onClick={() => removeIngredient(index)} size="sm" variant="ghost">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <Label>Instructions</Label>
              <Button type="button" onClick={addInstruction} size="sm" variant="outline">
                <Plus className="h-4 w-4 mr-1" />
                Add Step
              </Button>
            </div>
            <div className="space-y-2">
              {instructions.map((instruction, index) => (
                <div
                  key={index}
                  className="flex gap-2 items-start p-2 border rounded-lg hover:bg-muted/50 transition-colors cursor-move"
                  draggable
                  onDragStart={() => handleDragStart(index)}
                  onDragOver={handleDragOver}
                  onDrop={() => handleDrop(index)}
                >
                  <GripVertical className="flex-shrink-0 mt-1 text-muted-foreground" />
                  <div className="flex-shrink-0 w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center text-sm font-medium">
                    {index + 1}
                  </div>
                  <Textarea
                    value={instruction}
                    onChange={(e) => updateInstruction(index, e.target.value)}
                    placeholder={`Step ${index + 1} instructions`}
                    className="flex-1"
                    rows={2}
                  />
                  <Button
                    type="button"
                    onClick={() => removeInstruction(index)}
                    size="sm"
                    variant="ghost"
                    className="flex-shrink-0"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? "Updating..." : "Update Recipe"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
