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
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Progress } from "@/components/ui/progress"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Import,
  FileText,
  Code,
  Wand2,
  Edit3,
  Trash2,
  Plus,
  Upload,
  CheckCircle,
  XCircle,
  AlertCircle,
  Camera,
  X,
} from "@/components/icons"
import { Link } from "lucide-react"
import { parseRecipeText, parseRecipeJSON } from "@/lib/utils/recipe-parser"
import { getRecipeEmoji } from "@/lib/utils/recipe-utils"
import { EmojiPicker } from "@/components/emoji-picker"
import { suggestEmojiForRecipe } from "@/lib/utils/emoji-suggestions"
import { toast } from "@/hooks/use-toast"

interface ImportRecipeDialogProps {
  onAddRecipe: (recipeData: {
    name: string
    cooking_time: number
    servings?: number
    image: string
    ingredients: { item: string; amount: string; category: string }[]
    instructions: string[]
  }) => Promise<void>
}

const EMOJIS = ["🍝", "🥘", "🍕", "🥗", "🍲", "🥙", "🍛", "🍜", "🥪", "🌮", "🍳", "🥞"]
const CATEGORIES = ["fruit & veg", "meat", "dairy", "cupboard", "bread", "freezer"]

interface ParsedRecipe {
  name: string
  cooking_time: number
  ingredients: { item: string; amount: string; category: string }[]
  instructions: string[]
  image?: string
  selected?: boolean
  parseError?: string
}

export function ImportRecipeDialog({ onAddRecipe }: ImportRecipeDialogProps) {
  const [open, setOpen] = useState(false)
  const [activeTab, setActiveTab] = useState("image")
  const [textInput, setTextInput] = useState("")
  const [jsonInput, setJsonInput] = useState("")
  const [batchJsonInput, setBatchJsonInput] = useState("")
  const [parsedRecipe, setParsedRecipe] = useState<any>(null)
  const [batchRecipes, setBatchRecipes] = useState<ParsedRecipe[]>([])
  const [selectedEmoji, setSelectedEmoji] = useState("🍝")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [editingIngredient, setEditingIngredient] = useState<number | null>(null)
  const [editingInstruction, setEditingInstruction] = useState<number | null>(null)
  const [editingName, setEditingName] = useState(false)
  const [editingTime, setEditingTime] = useState(false)
  const [importProgress, setImportProgress] = useState(0)
  const [showReview, setShowReview] = useState(false)
  const [draggedInstructionIndex, setDraggedInstructionIndex] = useState<number | null>(null)
  const [imageFiles, setImageFiles] = useState<File[]>([])
  const [imagePreviewUrls, setImagePreviewUrls] = useState<string[]>([])
  const [isExtracting, setIsExtracting] = useState(false)
  const [urlInput, setUrlInput] = useState("")
  const [isExtractingUrl, setIsExtractingUrl] = useState(false)

  // Manual add state
  const [manualName, setManualName] = useState("")
  const [manualCookingTime, setManualCookingTime] = useState("")
  const [manualServings, setManualServings] = useState("4")
  const [manualEmoji, setManualEmoji] = useState("🍝")
  const [manualIngredients, setManualIngredients] = useState<{ item: string; amount: string; category: string }[]>([])
  const [manualInstructions, setManualInstructions] = useState<string[]>([])
  const [newManualIngredient, setNewManualIngredient] = useState({ item: "", amount: "", category: "" })
  const [newManualInstruction, setNewManualInstruction] = useState("")

  const handleParseBatch = () => {
    try {
      const data = JSON.parse(batchJsonInput)

      // Handle both array of recipes and single recipe wrapped in array
      const recipesArray = Array.isArray(data) ? data : [data]

      const parsed: ParsedRecipe[] = recipesArray.map((recipeData, index) => {
        try {
          const recipe = parseRecipeJSON(JSON.stringify(recipeData))
          const suggestedEmoji = getRecipeEmoji(recipe.name)
          return {
            ...recipe,
            image: recipeData.image || suggestedEmoji,
            selected: true,
            parseError: undefined,
          }
        } catch (error) {
          return {
            name: `Recipe ${index + 1} (Parse Error)`,
            cooking_time: 30,
            ingredients: [],
            instructions: [],
            image: "🍝",
            selected: false,
            parseError: error instanceof Error ? error.message : "Parse error",
          }
        }
      })

      setBatchRecipes(parsed)
      setShowReview(true)

      toast({
        title: "Batch parsed successfully",
        description: `Found ${parsed.length} recipes. Review and select which ones to import.`,
      })
    } catch (error) {
      toast({
        title: "Parse error",
        description: "Invalid JSON format. Please check your batch JSON and try again.",
        variant: "destructive",
      })
    }
  }

  const handleBatchImport = async () => {
    const selectedRecipes = batchRecipes.filter((recipe) => recipe.selected && !recipe.parseError)

    if (selectedRecipes.length === 0) {
      toast({
        title: "No recipes selected",
        description: "Please select at least one recipe to import.",
        variant: "destructive",
      })
      return
    }

    setIsSubmitting(true)
    setImportProgress(0)

    let successCount = 0
    let errorCount = 0

    for (let i = 0; i < selectedRecipes.length; i++) {
      const recipe = selectedRecipes[i]
      try {
        await onAddRecipe({
          name: recipe.name,
          cooking_time: recipe.cooking_time,
          image: recipe.image || "🍝",
          ingredients: recipe.ingredients,
          instructions: recipe.instructions,
        })
        successCount++
      } catch (error) {
        errorCount++
        console.error(`Failed to import recipe: ${recipe.name}`, error)
      }

      setImportProgress(((i + 1) / selectedRecipes.length) * 100)
    }

    setIsSubmitting(false)

    if (successCount > 0) {
      toast({
        title: "Batch import completed",
        description: `Successfully imported ${successCount} recipes${errorCount > 0 ? `, ${errorCount} failed` : ""}.`,
      })

      // Reset form
      setBatchJsonInput("")
      setBatchRecipes([])
      setShowReview(false)
      setImportProgress(0)
      setOpen(false)
    } else {
      toast({
        title: "Import failed",
        description: "No recipes were successfully imported.",
        variant: "destructive",
      })
    }
  }

  const handleParseText = () => {
    try {
      const parsed = parseRecipeText(textInput)
      const suggestedEmoji = getRecipeEmoji(parsed.name)
      setSelectedEmoji(suggestedEmoji)
      setParsedRecipe(parsed)
      toast({
        title: "Recipe parsed successfully",
        description: "Review the parsed recipe and make any adjustments before importing.",
      })
    } catch (error) {
      toast({
        title: "Parse error",
        description: "Failed to parse the recipe text. Please check the format and try again.",
        variant: "destructive",
      })
    }
  }

  const handleParseJSON = () => {
    try {
      const parsed = parseRecipeJSON(jsonInput)
      const suggestedEmoji = getRecipeEmoji(parsed.name)
      setSelectedEmoji(suggestedEmoji)
      setParsedRecipe(parsed)
      toast({
        title: "JSON parsed successfully",
        description: "Review the parsed recipe and make any adjustments before importing.",
      })
    } catch (error) {
      toast({
        title: "Parse error",
        description: "Invalid JSON format. Please check your JSON and try again.",
        variant: "destructive",
      })
    }
  }

  const handleImport = async () => {
    if (!parsedRecipe) return

    setIsSubmitting(true)
    try {
      await onAddRecipe({
        ...parsedRecipe,
        servings: parsedRecipe.servings ?? 4,
        image: selectedEmoji,
      })

      // Reset form
      setTextInput("")
      setJsonInput("")
      setParsedRecipe(null)
      setSelectedEmoji("🍝")
      setOpen(false)

      toast({
        title: "Recipe imported",
        description: `${parsedRecipe.name} has been added to your recipe library.`,
      })
    } catch (error) {
      toast({
        title: "Import failed",
        description: error instanceof Error ? error.message : "Failed to import recipe",
        variant: "destructive",
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  const exampleBatchJSON = `[
  {
    "name": "Chicken Stir Fry",
    "cooking_time": 20,
    "image": "🥘",
    "ingredients": [
      {"item": "chicken breast", "amount": "500g sliced", "category": "meat"},
      {"item": "bell peppers", "amount": "2 mixed colors", "category": "fruit & veg"},
      {"item": "soy sauce", "amount": "3 tbsp", "category": "cupboard"},
      {"item": "garlic", "amount": "3 cloves", "category": "fruit & veg"}
    ],
    "instructions": [
      "Heat oil in a large wok over high heat.",
      "Add chicken and cook until golden brown, about 5-6 minutes.",
      "Add vegetables and stir-fry for 3-4 minutes.",
      "Add soy sauce and serve over rice."
    ]
  },
  {
    "name": "Pasta Carbonara",
    "cooking_time": 25,
    "image": "🍝",
    "ingredients": [
      {"item": "spaghetti", "amount": "400g", "category": "cupboard"},
      {"item": "bacon", "amount": "200g diced", "category": "meat"},
      {"item": "eggs", "amount": "4 large", "category": "dairy"},
      {"item": "parmesan cheese", "amount": "100g grated", "category": "dairy"}
    ],
    "instructions": [
      "Cook spaghetti according to package directions.",
      "Fry bacon until crispy.",
      "Whisk eggs with parmesan and black pepper.",
      "Combine hot pasta with bacon, then stir in egg mixture."
    ]
  }
]`

  const exampleTextRecipe = `Spaghetti Carbonara
Cooking time: 25 minutes

Ingredients:
- 400g spaghetti
- 200g bacon, diced
- 4 large eggs
- 100g parmesan cheese, grated
- Black pepper to taste
- Salt to taste

Instructions:
1. Bring a large pot of salted water to boil and cook spaghetti according to package directions.
2. While pasta cooks, fry bacon in a large pan until crispy.
3. In a bowl, whisk together eggs, grated parmesan, and black pepper.
4. Drain pasta, reserving 1 cup of pasta water.
5. Add hot pasta to the pan with bacon, then stir in egg mixture.`

  const exampleJSONRecipe = `{
  "name": "Chicken Stir Fry",
  "cooking_time": 20,
  "ingredients": [
    {"item": "chicken breast", "amount": "500g sliced", "category": "meat"},
    {"item": "bell peppers", "amount": "2 mixed colors", "category": "fruit & veg"},
    {"item": "soy sauce", "amount": "3 tbsp", "category": "cupboard"},
    {"item": "garlic", "amount": "3 cloves", "category": "fruit & veg"}
  ],
  "instructions": [
    "Heat oil in a large wok over high heat.",
    "Add chicken and cook until golden brown, about 5-6 minutes.",
    "Add vegetables and stir-fry for 3-4 minutes.",
    "Add soy sauce and serve over rice."
  ]
}`

  const updateIngredient = (index: number, field: string, value: string) => {
    if (!parsedRecipe) return
    const updatedIngredients = [...parsedRecipe.ingredients]
    updatedIngredients[index] = { ...updatedIngredients[index], [field]: value }
    setParsedRecipe({ ...parsedRecipe, ingredients: updatedIngredients })
  }

  const deleteIngredient = (index: number) => {
    if (!parsedRecipe) return
    const updatedIngredients = parsedRecipe.ingredients.filter((_: any, i: number) => i !== index)
    setParsedRecipe({ ...parsedRecipe, ingredients: updatedIngredients })
  }

  const addIngredient = () => {
    if (!parsedRecipe) return
    const newIngredient = { item: "New ingredient", amount: "to taste", category: "cupboard" }
    setParsedRecipe({
      ...parsedRecipe,
      ingredients: [...parsedRecipe.ingredients, newIngredient],
    })
    setEditingIngredient(parsedRecipe.ingredients.length)
  }

  const updateInstruction = (index: number, value: string) => {
    if (!parsedRecipe) return
    const updatedInstructions = [...parsedRecipe.instructions]
    updatedInstructions[index] = value
    setParsedRecipe({ ...parsedRecipe, instructions: updatedInstructions })
  }

  const deleteInstruction = (index: number) => {
    if (!parsedRecipe) return
    const updatedInstructions = parsedRecipe.instructions.filter((_: string, i: number) => i !== index)
    setParsedRecipe({ ...parsedRecipe, instructions: updatedInstructions })
  }

  const addInstruction = () => {
    if (!parsedRecipe) return
    setParsedRecipe({
      ...parsedRecipe,
      instructions: [...parsedRecipe.instructions, "New instruction step"],
    })
    setEditingInstruction(parsedRecipe.instructions.length)
  }

  const handleInstructionDragStart = (index: number) => {
    setDraggedInstructionIndex(index)
  }

  const handleInstructionDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = "move"
  }

  const handleInstructionDrop = (targetIndex: number) => {
    if (draggedInstructionIndex === null || draggedInstructionIndex === targetIndex || !parsedRecipe) return

    const updatedInstructions = [...parsedRecipe.instructions]
    const [movedInstruction] = updatedInstructions.splice(draggedInstructionIndex, 1)
    updatedInstructions.splice(targetIndex, 0, movedInstruction)
    setParsedRecipe({ ...parsedRecipe, instructions: updatedInstructions })
    setDraggedInstructionIndex(null)
  }

  const resizeImage = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onerror = reject
      reader.onload = (e) => {
        const img = new Image()
        img.onerror = reject
        img.onload = () => {
          const maxDim = 1024
          let { width, height } = img
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width)
              width = maxDim
            } else {
              width = Math.round((width * maxDim) / height)
              height = maxDim
            }
          }
          const canvas = document.createElement("canvas")
          canvas.width = width
          canvas.height = height
          canvas.getContext("2d")!.drawImage(img, 0, 0, width, height)
          resolve(canvas.toDataURL("image/jpeg", 0.85).split(",")[1])
        }
        img.src = e.target?.result as string
      }
      reader.readAsDataURL(file)
    })

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    if (files.length === 0) return

    const oversized = files.filter((f) => f.size > 20 * 1024 * 1024)
    if (oversized.length > 0) {
      toast({ title: "Image too large", description: "Please choose images under 20 MB each.", variant: "destructive" })
      return
    }

    const remaining = 4 - imageFiles.length
    const toAdd = files.slice(0, remaining)

    if (files.length > remaining) {
      toast({ title: "Maximum 4 images", description: "Only the first images were added.", variant: "destructive" })
    }

    const newUrls = toAdd.map((f) => URL.createObjectURL(f))
    setImageFiles((prev) => [...prev, ...toAdd])
    setImagePreviewUrls((prev) => [...prev, ...newUrls])
    // reset input so same file can be re-selected if removed
    e.target.value = ""
  }

  const removeImage = (index: number) => {
    URL.revokeObjectURL(imagePreviewUrls[index])
    setImageFiles((prev) => prev.filter((_, i) => i !== index))
    setImagePreviewUrls((prev) => prev.filter((_, i) => i !== index))
  }

  const handleExtractFromImage = async () => {
    if (imageFiles.length === 0) return
    setIsExtracting(true)
    try {
      const images = await Promise.all(
        imageFiles.map(async (file) => ({
          imageData: await resizeImage(file),
          mediaType: file.type || "image/jpeg",
        }))
      )

      const res = await fetch("/api/recipes/import-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ images }),
      })

      const json = await res.json()
      if (!res.ok || json.error) throw new Error(json.error ?? "Extraction failed")

      const emoji = getRecipeEmoji(json.data.name)
      setSelectedEmoji(emoji)
      setParsedRecipe(json.data)
      toast({ title: "Recipe extracted!", description: "Review and adjust before importing." })
    } catch (err) {
      toast({
        title: "Extraction failed",
        description: err instanceof Error ? err.message : "Please try a clearer photo.",
        variant: "destructive",
      })
    } finally {
      setIsExtracting(false)
    }
  }

  const handleExtractFromUrl = async () => {
    if (!urlInput.trim()) return
    setIsExtractingUrl(true)
    try {
      const res = await fetch("/api/recipes/import-from-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: urlInput.trim() }),
      })
      const json = await res.json()
      if (!res.ok || json.error) throw new Error(json.error ?? "Extraction failed")
      const emoji = getRecipeEmoji(json.data.name)
      setSelectedEmoji(emoji)
      setParsedRecipe(json.data)
      toast({ title: "Recipe extracted!", description: "Review and adjust before importing." })
    } catch (err) {
      toast({
        title: "Extraction failed",
        description: err instanceof Error ? err.message : "Could not extract a recipe from that URL.",
        variant: "destructive",
      })
    } finally {
      setIsExtractingUrl(false)
    }
  }

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!manualName || !manualCookingTime || manualIngredients.length === 0 || manualInstructions.length === 0) return
    setIsSubmitting(true)
    try {
      await onAddRecipe({
        name: manualName,
        cooking_time: Number.parseInt(manualCookingTime),
        servings: Number.parseInt(manualServings) || 4,
        image: manualEmoji,
        ingredients: manualIngredients,
        instructions: manualInstructions,
      })
      setManualName("")
      setManualCookingTime("")
      setManualServings("4")
      setManualEmoji("🍝")
      setManualIngredients([])
      setManualInstructions([])
      setOpen(false)
      toast({ title: "Recipe added", description: `${manualName} has been added to your library.` })
    } catch (error) {
      toast({ title: "Failed to add recipe", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="px-8 py-6 text-base">
          <Plus className="h-4 w-4 mr-2" />
          Add Recipe
        </Button>
      </DialogTrigger>
      <DialogContent className="w-[calc(100vw-1rem)] max-w-6xl max-h-[90vh] overflow-y-auto overflow-x-hidden">
        <DialogHeader>
          <DialogTitle>Add Recipe</DialogTitle>
          <DialogDescription>
            Add a recipe manually, import from a photo, paste text or JSON, or batch import multiple at once.
          </DialogDescription>
        </DialogHeader>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-6">
            <TabsTrigger value="url" className="flex items-center justify-center gap-1.5 px-1">
              <Link className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline truncate">URL</span>
            </TabsTrigger>
            <TabsTrigger value="image" className="flex items-center justify-center gap-1.5 px-1">
              <Camera className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline truncate">Photo</span>
            </TabsTrigger>
            <TabsTrigger value="manual" className="flex items-center justify-center gap-1.5 px-1">
              <Plus className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline truncate">Manual</span>
            </TabsTrigger>
            <TabsTrigger value="single" className="flex items-center justify-center gap-1.5 px-1">
              <FileText className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline truncate">Text</span>
            </TabsTrigger>
            <TabsTrigger value="json" className="flex items-center justify-center gap-1.5 px-1">
              <Code className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline truncate">JSON</span>
            </TabsTrigger>
            <TabsTrigger value="batch" className="flex items-center justify-center gap-1.5 px-1">
              <Upload className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline truncate">Batch</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="url" className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="url-input">Recipe URL</Label>
              <div className="flex gap-2">
                <Input
                  id="url-input"
                  type="url"
                  placeholder="https://www.example.com/recipe/..."
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") handleExtractFromUrl() }}
                  className="flex-1"
                />
                <Button
                  type="button"
                  onClick={handleExtractFromUrl}
                  disabled={!urlInput.trim() || isExtractingUrl}
                >
                  {isExtractingUrl ? (
                    <>
                      <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                      Fetching…
                    </>
                  ) : (
                    <>
                      <Wand2 className="h-4 w-4 mr-2" />
                      Extract
                    </>
                  )}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Paste the URL of any recipe page — we'll extract the ingredients and steps automatically.
              </p>
            </div>
          </TabsContent>

          <TabsContent value="single" className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="text-input">Paste Recipe Text</Label>
              <Textarea
                id="text-input"
                placeholder="Paste your recipe here..."
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                className="min-h-[200px]"
              />
              <div className="flex justify-between items-center">
                <Button type="button" variant="outline" size="sm" onClick={() => setTextInput(exampleTextRecipe)}>
                  Load Example
                </Button>
                <Button type="button" onClick={handleParseText} disabled={!textInput.trim()}>
                  <Wand2 className="h-4 w-4 mr-2" />
                  Parse Recipe
                </Button>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="json" className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="json-input">Paste Recipe JSON</Label>
              <Textarea
                id="json-input"
                placeholder="Paste your recipe JSON here..."
                value={jsonInput}
                onChange={(e) => setJsonInput(e.target.value)}
                className="min-h-[200px] font-mono text-sm"
              />
              <div className="flex justify-between items-center">
                <Button type="button" variant="outline" size="sm" onClick={() => setJsonInput(exampleJSONRecipe)}>
                  Load Example
                </Button>
                <Button type="button" onClick={handleParseJSON} disabled={!jsonInput.trim()}>
                  <Wand2 className="h-4 w-4 mr-2" />
                  Parse JSON
                </Button>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="batch" className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="batch-json-input">Paste Batch Recipe JSON</Label>
              <div className="text-sm text-muted-foreground mb-2">
                <p>
                  <strong>JSON Structure:</strong> Array of recipe objects. Each recipe should have:
                </p>
                <ul className="list-disc list-inside mt-1 space-y-1">
                  <li>
                    <code>name</code> (string) - Recipe name
                  </li>
                  <li>
                    <code>cooking_time</code> (number) - Cooking time in minutes
                  </li>
                  <li>
                    <code>image</code> (string, optional) - Emoji for the recipe
                  </li>
                  <li>
                    <code>ingredients</code> (array) - Each with item, amount, category
                  </li>
                  <li>
                    <code>instructions</code> (array) - Array of instruction strings
                  </li>
                </ul>
              </div>
              <Textarea
                id="batch-json-input"
                placeholder="Paste your batch recipe JSON here..."
                value={batchJsonInput}
                onChange={(e) => setBatchJsonInput(e.target.value)}
                className="min-h-[300px] font-mono text-sm"
              />
              <div className="flex justify-between items-center">
                <Button type="button" variant="outline" size="sm" onClick={() => setBatchJsonInput(exampleBatchJSON)}>
                  Load Example
                </Button>
                <Button type="button" onClick={handleParseBatch} disabled={!batchJsonInput.trim()}>
                  <Wand2 className="h-4 w-4 mr-2" />
                  Parse Batch
                </Button>
              </div>
            </div>

            {showReview && batchRecipes.length > 0 && (
              <div className="space-y-4 border-t pt-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold">Review Batch ({batchRecipes.length} recipes)</h3>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setBatchRecipes((prev) => prev.map((r) => ({ ...r, selected: true })))}
                    >
                      Select All
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setBatchRecipes((prev) => prev.map((r) => ({ ...r, selected: false })))}
                    >
                      Deselect All
                    </Button>
                  </div>
                </div>

                <div className="grid gap-4 max-h-[400px] overflow-y-auto">
                  {batchRecipes.map((recipe, index) => (
                    <Card key={index} className={`${recipe.parseError ? "border-destructive" : ""}`}>
                      <CardHeader className="pb-2">
                        <div className="flex items-center gap-3">
                          <Checkbox
                            checked={recipe.selected}
                            onCheckedChange={(checked) => {
                              setBatchRecipes((prev) =>
                                prev.map((r, i) => (i === index ? { ...r, selected: !!checked } : r)),
                              )
                            }}
                            disabled={!!recipe.parseError}
                          />
                          <div className="flex items-center gap-2 flex-1">
                            <span className="text-lg">{recipe.image}</span>
                            <CardTitle className="text-base">{recipe.name}</CardTitle>
                            <Badge variant="secondary">{recipe.cooking_time} min</Badge>
                            {recipe.parseError ? (
                              <Badge variant="destructive" className="flex items-center gap-1">
                                <XCircle className="h-3 w-3" />
                                Parse Error
                              </Badge>
                            ) : (
                              <Badge variant="default" className="flex items-center gap-1">
                                <CheckCircle className="h-3 w-3" />
                                Ready
                              </Badge>
                            )}
                          </div>
                        </div>
                        {recipe.parseError && (
                          <div className="text-sm text-destructive flex items-center gap-1 mt-1">
                            <AlertCircle className="h-3 w-3" />
                            {recipe.parseError}
                          </div>
                        )}
                      </CardHeader>
                      {!recipe.parseError && (
                        <CardContent className="pt-0">
                          <div className="grid grid-cols-2 gap-4 text-sm">
                            <div>
                              <p className="font-medium mb-1">Ingredients ({recipe.ingredients.length})</p>
                              <ul className="text-muted-foreground space-y-1">
                                {recipe.ingredients.slice(0, 3).map((ing, i) => (
                                  <li key={i}>
                                    {ing.amount} {ing.item}
                                  </li>
                                ))}
                                {recipe.ingredients.length > 3 && <li>... and {recipe.ingredients.length - 3} more</li>}
                              </ul>
                            </div>
                            <div>
                              <p className="font-medium mb-1">Instructions ({recipe.instructions.length})</p>
                              <ul className="text-muted-foreground space-y-1">
                                {recipe.instructions.slice(0, 2).map((inst, i) => (
                                  <li key={i}>
                                    {i + 1}. {inst.substring(0, 50)}...
                                  </li>
                                ))}
                                {recipe.instructions.length > 2 && (
                                  <li>... and {recipe.instructions.length - 2} more steps</li>
                                )}
                              </ul>
                            </div>
                          </div>
                        </CardContent>
                      )}
                    </Card>
                  ))}
                </div>

                {isSubmitting && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span>Importing recipes...</span>
                      <span>{Math.round(importProgress)}%</span>
                    </div>
                    <Progress value={importProgress} className="w-full" />
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setShowReview(false)}>
                    Back to Edit
                  </Button>
                  <Button
                    type="button"
                    onClick={handleBatchImport}
                    disabled={isSubmitting || batchRecipes.filter((r) => r.selected && !r.parseError).length === 0}
                  >
                    {isSubmitting
                      ? "Importing..."
                      : `Import ${batchRecipes.filter((r) => r.selected && !r.parseError).length} Recipes`}
                  </Button>
                </div>
              </div>
            )}
          </TabsContent>
          <TabsContent value="image" className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Upload up to 4 photos — TikTok screenshots, recipe cards, or webpages. Claude will merge them into one recipe.
            </p>

            {/* Thumbnail grid */}
            {imagePreviewUrls.length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                {imagePreviewUrls.map((url, i) => (
                  <div key={i} className="relative rounded-xl overflow-hidden bg-muted aspect-video">
                    <img src={url} alt={`Recipe image ${i + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removeImage(i)}
                      className="absolute top-1.5 right-1.5 h-6 w-6 rounded-full bg-black/60 text-white flex items-center justify-center text-sm leading-none hover:bg-black/80"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Add photo button — shown when < 4 images */}
            {imageFiles.length < 4 && (
              <label className="block cursor-pointer">
                <div className="flex flex-col items-center justify-center gap-3 p-8 border-2 border-dashed rounded-xl transition-colors hover:bg-muted/50 active:bg-muted min-h-[140px]">
                  <Camera className="h-10 w-10 text-muted-foreground" />
                  <div className="text-center space-y-1">
                    <p className="font-medium text-base">
                      {imageFiles.length === 0 ? "Tap to add photo" : "Add another photo"}
                    </p>
                    <p className="text-xs text-muted-foreground">JPEG, PNG or WebP · max 20 MB each · up to 4 images</p>
                  </div>
                </div>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="sr-only"
                  multiple
                  onChange={handleImageSelect}
                />
              </label>
            )}

            {isExtracting ? (
              <div className="flex flex-col items-center gap-3 py-6">
                <div className="h-9 w-9 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                <p className="text-sm text-muted-foreground">Extracting recipe… this takes a few seconds</p>
              </div>
            ) : (
              <Button
                type="button"
                size="lg"
                className="w-full"
                onClick={handleExtractFromImage}
                disabled={imageFiles.length === 0}
              >
                <Camera className="h-4 w-4 mr-2" />
                Extract Recipe{imageFiles.length > 1 ? ` from ${imageFiles.length} images` : ""}
              </Button>
            )}
          </TabsContent>

          <TabsContent value="manual" className="space-y-4">
            <form onSubmit={handleManualSubmit} className="space-y-5">
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2 col-span-1">
                  <Label htmlFor="manual-name">Recipe Name</Label>
                  <Input
                    id="manual-name"
                    value={manualName}
                    onChange={(e) => {
                      setManualName(e.target.value)
                      if (e.target.value.length >= 3) setManualEmoji(suggestEmojiForRecipe(e.target.value))
                    }}
                    placeholder="Enter recipe name"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="manual-time">Cooking Time (min)</Label>
                  <Input
                    id="manual-time"
                    type="number"
                    value={manualCookingTime}
                    onChange={(e) => setManualCookingTime(e.target.value)}
                    placeholder="30"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="manual-servings">Servings</Label>
                  <Input
                    id="manual-servings"
                    type="number"
                    min="1"
                    value={manualServings}
                    onChange={(e) => setManualServings(e.target.value)}
                    placeholder="4"
                    required
                  />
                </div>
              </div>

              <EmojiPicker value={manualEmoji} onChange={setManualEmoji} />

              <div className="space-y-3">
                <Label>Ingredients</Label>
                <div className="grid grid-cols-12 gap-2">
                  <Input
                    className="col-span-5"
                    placeholder="Ingredient name"
                    value={newManualIngredient.item}
                    onChange={(e) => setNewManualIngredient({ ...newManualIngredient, item: e.target.value })}
                  />
                  <Input
                    className="col-span-3"
                    placeholder="Amount"
                    value={newManualIngredient.amount}
                    onChange={(e) => setNewManualIngredient({ ...newManualIngredient, amount: e.target.value })}
                  />
                  <Select
                    value={newManualIngredient.category}
                    onValueChange={(value) => setNewManualIngredient({ ...newManualIngredient, category: value })}
                  >
                    <SelectTrigger className="col-span-3">
                      <SelectValue placeholder="Category" />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORIES.map((cat) => (
                        <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    size="sm"
                    className="col-span-1"
                    onClick={() => {
                      if (newManualIngredient.item && newManualIngredient.amount && newManualIngredient.category) {
                        setManualIngredients([...manualIngredients, newManualIngredient])
                        setNewManualIngredient({ item: "", amount: "", category: "" })
                      }
                    }}
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {manualIngredients.map((ing, i) => (
                    <Badge key={i} variant="secondary" className="flex items-center gap-1">
                      {ing.item} ({ing.amount})
                      <button type="button" onClick={() => setManualIngredients(manualIngredients.filter((_, j) => j !== i))} className="ml-1 hover:text-destructive">
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <Label>Instructions</Label>
                <div className="flex gap-2">
                  <Textarea
                    placeholder="Add a cooking instruction..."
                    value={newManualInstruction}
                    onChange={(e) => setNewManualInstruction(e.target.value)}
                    className="flex-1"
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey && newManualInstruction.trim()) {
                        e.preventDefault()
                        setManualInstructions([...manualInstructions, newManualInstruction.trim()])
                        setNewManualInstruction("")
                      }
                    }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      if (newManualInstruction.trim()) {
                        setManualInstructions([...manualInstructions, newManualInstruction.trim()])
                        setNewManualInstruction("")
                      }
                    }}
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
                <div className="space-y-2">
                  {manualInstructions.map((inst, i) => (
                    <div key={i} className="flex items-start gap-2 p-3 bg-muted rounded-lg">
                      <span className="font-medium text-sm">{i + 1}.</span>
                      <span className="flex-1 text-sm">{inst}</span>
                      <button type="button" onClick={() => setManualInstructions(manualInstructions.filter((_, j) => j !== i))} className="hover:text-destructive">
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                <Button
                  type="submit"
                  disabled={isSubmitting || !manualName || !manualCookingTime || manualIngredients.length === 0 || manualInstructions.length === 0}
                >
                  {isSubmitting ? "Adding..." : "Add Recipe"}
                </Button>
              </div>
            </form>
          </TabsContent>
        </Tabs>

        {/* Single recipe preview section */}
        {parsedRecipe && activeTab !== "batch" && (
          <div className="space-y-4 border-t pt-4">
            <h3 className="text-lg font-semibold">Review Before Importing</h3>

            {/* Always-visible metadata row */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="col-span-2 space-y-1">
                <Label className="text-xs text-muted-foreground">Recipe Name</Label>
                <Input
                  value={parsedRecipe.name}
                  onChange={(e) => setParsedRecipe({ ...parsedRecipe, name: e.target.value })}
                  className="h-8 text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground flex items-center gap-1">
                  Cooking Time (min)
                  <span className="text-amber-500 font-medium">— please check</span>
                </Label>
                <Input
                  type="number"
                  min="1"
                  value={parsedRecipe.cooking_time}
                  onChange={(e) =>
                    setParsedRecipe({ ...parsedRecipe, cooking_time: Number.parseInt(e.target.value) || 30 })
                  }
                  className="h-8 text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Servings</Label>
                <Input
                  type="number"
                  min="1"
                  value={parsedRecipe.servings ?? 4}
                  onChange={(e) =>
                    setParsedRecipe({ ...parsedRecipe, servings: Number.parseInt(e.target.value) || 4 })
                  }
                  className="h-8 text-sm"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">Recipe Icon</Label>
              <div className="flex flex-wrap gap-2">
                {EMOJIS.map((emoji) => (
                  <Button
                    key={emoji}
                    type="button"
                    variant={selectedEmoji === emoji ? "default" : "outline"}
                    size="sm"
                    onClick={() => setSelectedEmoji(emoji)}
                  >
                    {emoji}
                  </Button>
                ))}
              </div>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <span>{selectedEmoji}</span>
                  <span>{parsedRecipe.name}</span>
                  <Badge variant="secondary">{parsedRecipe.cooking_time} min</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="font-semibold">Ingredients ({parsedRecipe.ingredients.length})</h4>
                    <Button type="button" size="sm" variant="outline" onClick={addIngredient}>
                      <Plus className="h-3 w-3 mr-1" />
                      Add
                    </Button>
                  </div>
                  <div className="space-y-2">
                    {parsedRecipe.ingredients.map((ingredient: any, index: number) => (
                      <div key={index} className="flex items-center gap-2 p-2 bg-muted/50 rounded group">
                        {editingIngredient === index ? (
                          <div className="flex-1 grid grid-cols-3 gap-2">
                            <Input
                              value={ingredient.item}
                              onChange={(e) => updateIngredient(index, "item", e.target.value)}
                              placeholder="Ingredient name"
                              className="col-span-1"
                            />
                            <Input
                              value={ingredient.amount}
                              onChange={(e) => updateIngredient(index, "amount", e.target.value)}
                              placeholder="Amount"
                              className="col-span-1"
                            />
                            <Select
                              value={ingredient.category}
                              onValueChange={(value) => updateIngredient(index, "category", value)}
                            >
                              <SelectTrigger className="col-span-1">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {CATEGORIES.map((category) => (
                                  <SelectItem key={category} value={category}>
                                    {category}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        ) : (
                          <div
                            className="flex-1 cursor-pointer hover:bg-muted/30 p-1 rounded"
                            onClick={() => setEditingIngredient(index)}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-medium">{ingredient.item}</span>
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-muted-foreground">{ingredient.amount}</span>
                                <Badge variant="outline" className="text-xs">
                                  {ingredient.category}
                                </Badge>
                              </div>
                            </div>
                          </div>
                        )}
                        <div className="flex gap-1">
                          {editingIngredient === index ? (
                            <Button type="button" size="sm" variant="ghost" onClick={() => setEditingIngredient(null)}>
                              Done
                            </Button>
                          ) : (
                            <Button type="button" size="sm" variant="ghost" onClick={() => setEditingIngredient(index)}>
                              <Edit3 className="h-3 w-3" />
                            </Button>
                          )}
                          <Button type="button" size="sm" variant="ghost" onClick={() => deleteIngredient(index)}>
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="font-semibold">Instructions ({parsedRecipe.instructions.length})</h4>
                    <Button type="button" size="sm" variant="outline" onClick={addInstruction}>
                      <Plus className="h-3 w-3 mr-1" />
                      Add
                    </Button>
                  </div>
                  <div className="space-y-2">
                    {parsedRecipe.instructions.map((instruction: string, index: number) => (
                      <div
                        key={index}
                        className="flex gap-2 p-2 bg-muted/50 rounded group cursor-move hover:bg-muted/80"
                        draggable
                        onDragStart={() => handleInstructionDragStart(index)}
                        onDragOver={handleInstructionDragOver}
                        onDrop={() => handleInstructionDrop(index)}
                      >
                        <span className="flex items-center text-muted-foreground cursor-grab active:cursor-grabbing">
                          ⋮⋮
                        </span>
                        <span className="font-medium text-sm mt-1 flex-shrink-0">{index + 1}.</span>
                        {editingInstruction === index ? (
                          <Textarea
                            value={instruction}
                            onChange={(e) => updateInstruction(index, e.target.value)}
                            onBlur={() => setEditingInstruction(null)}
                            className="flex-1 min-h-[60px]"
                            autoFocus
                          />
                        ) : (
                          <span
                            className="text-sm flex-1 cursor-pointer hover:bg-muted/30 p-1 rounded"
                            onClick={() => setEditingInstruction(index)}
                          >
                            {instruction}
                          </span>
                        )}
                        <div className="flex gap-1">
                          {editingInstruction === index ? (
                            <Button type="button" size="sm" variant="ghost" onClick={() => setEditingInstruction(null)}>
                              Done
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => setEditingInstruction(index)}
                            >
                              <Edit3 className="h-3 w-3" />
                            </Button>
                          )}
                          <Button type="button" size="sm" variant="ghost" onClick={() => deleteInstruction(index)}>
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setParsedRecipe(null)}>
                Cancel
              </Button>
              <Button type="button" onClick={handleImport} disabled={isSubmitting}>
                {isSubmitting ? "Importing..." : "Import Recipe"}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
