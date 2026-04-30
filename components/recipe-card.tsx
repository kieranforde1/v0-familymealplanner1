"use client"

import type { Recipe } from "@/lib/types"
import { Card, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Clock, Trash2, Edit, ChefHat, Sparkles } from "@/components/ui/icons"
import { isSlowCookerRecipe } from "@/lib/utils/recipe-utils"
import { StarRating } from "@/components/star-rating"

interface RecipeCardProps {
  recipe: Recipe
  onDelete?: (recipeId: string) => void
  onEdit?: (recipe: Recipe) => void
  onSelect?: (recipe: Recipe) => void
  onChefMode?: (recipe: Recipe) => void
  onSuggest?: (recipe: Recipe) => void
  onRatingChange?: (recipeId: string, rating: number | null) => void
  isSelected?: boolean
  showActions?: boolean
}

// <CHANGE> Reduced recipe card padding from p-3 to p-2
export function RecipeCard({
  recipe,
  onDelete,
  onEdit,
  onSelect,
  onChefMode,
  onSuggest,
  onRatingChange,
  isSelected = false,
  showActions = true,
}: RecipeCardProps) {
  const isSlowCooker = isSlowCookerRecipe(recipe)

  return (
    <Card
      className={`cursor-pointer transition-all hover:shadow-md ${
        isSelected ? "ring-2 ring-primary bg-primary/5" : ""
      }`}
      onClick={() => onSelect?.(recipe)}
    >
      <CardHeader className="p-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-2xl leading-none">{recipe.image}</span>
            <CardTitle className="text-sm font-semibold leading-tight line-clamp-2">{recipe.name}</CardTitle>
          </div>
          {showActions && (
            <div className="flex gap-1 flex-shrink-0">
              {onEdit && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation()
                    onEdit(recipe)
                  }}
                  className="text-muted-foreground hover:text-primary h-7 w-7 p-0"
                >
                  <Edit size={14} />
                </Button>
              )}
              {onDelete && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation()
                    onDelete(recipe.id)
                  }}
                  className="text-muted-foreground hover:text-destructive h-7 w-7 p-0"
                >
                  <Trash2 size={14} />
                </Button>
              )}
            </div>
          )}
        </div>
        <div className="flex items-center justify-between mt-1.5">
          <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Clock size={14} />
            <span>{recipe.cooking_time} min</span>
          </div>
          {isSlowCooker && (
            <Badge variant="secondary" className="text-xs px-2 py-0.5 h-5">
              🍲 Slow Cooker
            </Badge>
          )}
        </div>
        <div className="flex items-center justify-between mt-1.5">
          <StarRating
            rating={recipe.rating}
            onRatingChange={onRatingChange ? (rating) => onRatingChange(recipe.id, rating) : undefined}
            readonly={!onRatingChange}
            size="sm"
          />
          {recipe.times_planned > 0 && (
            <span className="text-xs text-muted-foreground">
              Planned {recipe.times_planned}x
            </span>
          )}
        </div>
        {(onChefMode || onSuggest) && (
          <div className={`mt-1.5 flex gap-1.5 ${onChefMode && onSuggest ? "" : ""}`}>
            {onChefMode && (
              <Button
                variant="default"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation()
                  onChefMode(recipe)
                }}
                className={`h-8 text-xs ${onSuggest ? "flex-1" : "w-full"}`}
              >
                <ChefHat size={14} className="mr-1" />
                Start cooking
              </Button>
            )}
            {onSuggest && (
              <Button
                variant="outline"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation()
                  onSuggest(recipe)
                }}
                className={`h-8 text-xs ${onChefMode ? "flex-shrink-0 px-2" : "w-full"}`}
                title="Get AI suggestions"
              >
                <Sparkles size={14} className={onChefMode ? "" : "mr-1"} />
                {!onChefMode && "Suggest improvements"}
              </Button>
            )}
          </div>
        )}
      </CardHeader>
    </Card>
  )
}
