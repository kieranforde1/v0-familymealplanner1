"use client"

import type React from "react"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Plus, X } from "@/components/ui/icons"
import { Badge } from "@/components/ui/badge"
import { EmojiPicker } from "@/components/emoji-picker"
import { suggestEmojiForRecipe } from "@/lib/utils/emoji-suggestions"

interface AddRecipeDialogProps {
  onAddRecipe: (recipeData: {
    name: string
    cooking_time: number
    image: string
    ingredients: { item: string; amount: string; category: string }[]
    instructions: string[]
  }) => Promise<void>
}

const CATEGORIES = ["fruit & veg", "meat", "dairy", "cupboard", "bread", "freezer"] as const
const EMOJIS = ["🍝", "🥘", "🍕", "🥗", "🍲", "🥙", "🍛", "🍜", "🥪", "🌮", "🍳", "🥞"]

export function AddRecipeDialog({ onAddRecipe }: AddRecipeDialogProps) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [cookingTime, setCookingTime] = useState("")
  const [selectedEmoji, setSelectedEmoji] = useState("🍝")
  const [ingredients, setIngredients] = useState<{ item: string; amount: string; category: string }[]>([])
  const [instructions, setInstructions] = useState<string[]>([])
  const [newIngredient, setNewIngredient] = useState({ item: "", amount: "", category: "" })
  const [newInstruction, setNewInstruction] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleNameChange = (newName: string) => {
    setName(newName)
    // Auto-suggest emoji when name has enough characters
    if (newName.length >= 3) {
      const suggestedEmoji = suggestEmojiForRecipe(newName)
      setSelectedEmoji(suggestedEmoji)
    }
  }

  const addIngredient = () => {
    if (newIngredient.item && newIngredient.amount && newIngredient.category) {
      setIngredients([...ingredients, newIngredient])
      setNewIngredient({ item: "", amount: "", category: "" })
    }
  }

  const removeIngredient = (index: number) => {
    console.log("[v0] Removing ingredient at index:", index)
    console.log("[v0] Current ingredients:", ingredients)

    if (index < 0 || index >= ingredients.length) {
      console.log("[v0] Invalid index for ingredient removal:", index)
      return
    }

    try {
      const updatedIngredients = ingredients.filter((_, i) => i !== index)
      console.log("[v0] Updated ingredients:", updatedIngredients)
      setIngredients(updatedIngredients)
    } catch (error) {
      console.error("[v0] Error removing ingredient:", error)
    }
  }

  const addInstruction = () => {
    if (newInstruction.trim()) {
      setInstructions([...instructions, newInstruction.trim()])
      setNewInstruction("")
    }
  }

  const removeInstruction = (index: number) => {
    setInstructions(instructions.filter((_, i) => i !== index))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name || !cookingTime || ingredients.length === 0 || instructions.length === 0) return

    setIsSubmitting(true)
    try {
      await onAddRecipe({
        name,
        cooking_time: Number.parseInt(cookingTime),
        image: selectedEmoji,
        ingredients,
        instructions,
      })

      // Reset form
      setName("")
      setCookingTime("")
      setSelectedEmoji("🍝")
      setIngredients([])
      setInstructions([])
      setOpen(false)
    } catch (error) {
      console.error("Failed to add recipe:", error)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus size={16} className="mr-2" />
          Add Recipe
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add New Recipe</DialogTitle>
          <DialogDescription>
            Create a new recipe by filling in the details below. Add ingredients and cooking instructions.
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
                required
              />
            </div>
          </div>

          <EmojiPicker value={selectedEmoji} onChange={setSelectedEmoji} />

          <div className="space-y-4">
            <Label>Ingredients</Label>
            <div className="grid grid-cols-12 gap-2">
              <Input
                className="col-span-5"
                placeholder="Ingredient name"
                value={newIngredient.item}
                onChange={(e) => setNewIngredient({ ...newIngredient, item: e.target.value })}
              />
              <Input
                className="col-span-3"
                placeholder="Amount"
                value={newIngredient.amount}
                onChange={(e) => setNewIngredient({ ...newIngredient, amount: e.target.value })}
              />
              <Select
                value={newIngredient.category}
                onValueChange={(value) => setNewIngredient({ ...newIngredient, category: value })}
              >
                <SelectTrigger className="col-span-3">
                  <SelectValue placeholder="Category" />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((category) => (
                    <SelectItem key={category} value={category}>
                      {category}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button type="button" onClick={addIngredient} size="sm" className="col-span-1">
                <Plus size={16} />
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {ingredients.map((ingredient, index) => (
                <Badge key={index} variant="secondary" className="flex items-center gap-1">
                  {ingredient.item} ({ingredient.amount})
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => removeIngredient(index)}
                    className="h-4 w-4 p-0 hover:bg-transparent"
                  >
                    <X size={12} />
                  </Button>
                </Badge>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <Label>Instructions</Label>
            <div className="flex gap-2">
              <Textarea
                placeholder="Add cooking instruction..."
                value={newInstruction}
                onChange={(e) => setNewInstruction(e.target.value)}
                className="flex-1"
              />
              <Button type="button" onClick={addInstruction} size="sm">
                <Plus size={16} />
              </Button>
            </div>
            <div className="space-y-2">
              {instructions.map((instruction, index) => (
                <div key={index} className="flex items-start gap-2 p-3 bg-muted rounded-lg">
                  <span className="font-medium text-sm">{index + 1}.</span>
                  <span className="flex-1 text-sm">{instruction}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => removeInstruction(index)}
                    className="h-6 w-6 p-0"
                  >
                    <X size={12} />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Adding..." : "Add Recipe"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
