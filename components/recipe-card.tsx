"use client"

import type { Recipe } from "@/lib/types"
import { Card, CardHeader } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Clock, Trash2, Edit, ChefHat, Sparkles, History } from "@/components/ui/icons"
import { isSlowCookerRecipe } from "@/lib/utils/recipe-utils"
import { StarRating } from "@/components/star-rating"

interface RecipeCardProps {
  recipe: Recipe
  onDelete?: (recipeId: string) => void
  onEdit?: (recipe: Recipe) => void
  onSelect?: (recipe: Recipe) => void
  onChefMode?: (recipe: Recipe) => void
  onSuggest?: (recipe: Recipe) => void
  onHistory?: (recipe: Recipe) => void
  onRatingChange?: (recipeId: string, rating: number | null) => void
  isSelected?: boolean
  showActions?: boolean
  // From saved Ocado prices; partial when some ingredients have no price yet
  cost?: { perPortionPence: number; priced: number; ingredients: number }
}

export function RecipeCard({
  recipe,
  onDelete,
  onEdit,
  onSelect,
  onChefMode,
  onSuggest,
  onHistory,
  onRatingChange,
  isSelected = false,
  showActions = true,
  cost,
}: RecipeCardProps) {
  const isSlowCooker = isSlowCookerRecipe(recipe)

  return (
    <Card
      className={`cursor-pointer transition-all duration-150 hover:shadow-md border border-border/60 shadow-none ${
        isSelected ? "ring-2 ring-primary bg-primary/5" : "bg-card"
      }`}
      onClick={() => onSelect?.(recipe)}
    >
      <CardHeader className="p-4 sm:p-5">
        {/* Top row: emoji block + title + action icons */}
        <div className="flex items-start gap-3">
          {/* Emoji block */}
          <div className="flex-shrink-0 w-14 h-14 rounded-xl bg-primary/10 flex items-center justify-center text-2xl leading-none">
            {recipe.image}
          </div>

          {/* Title + meta */}
          <div className="flex-1 min-w-0">
            <h3 className="font-serif font-semibold text-base leading-snug line-clamp-2 text-foreground">
              {recipe.name}
            </h3>
            <div className="flex items-center gap-2.5 mt-1.5 flex-wrap">
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <Clock size={12} />
                {recipe.cooking_time}m
              </span>
              {recipe.calories_per_portion != null && (
                <span className="text-xs text-muted-foreground">· ~{recipe.calories_per_portion} kcal</span>
              )}
              {cost && (
                <span
                  className="text-xs text-muted-foreground"
                  title={`Priced ${cost.priced} of ${cost.ingredients} ingredients from saved Ocado prices`}
                >
                  · {cost.priced < cost.ingredients ? "from " : ""}£{(cost.perPortionPence / 100).toFixed(2)}/portion
                </span>
              )}
              {isSlowCooker && (
                <span className="text-xs text-muted-foreground">🍲 Slow cooker</span>
              )}
              {recipe.times_planned > 0 && (
                <span className="text-xs text-muted-foreground">· {recipe.times_planned}x planned</span>
              )}
            </div>
          </div>

          {/* Action icons */}
          {showActions && (
            <div className="flex gap-0.5 flex-shrink-0 -mt-0.5">
              {onHistory && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={(e) => { e.stopPropagation(); onHistory(recipe) }}
                  className="text-muted-foreground hover:text-primary h-7 w-7 p-0"
                  title="Version history"
                >
                  <History size={13} />
                </Button>
              )}
              {onEdit && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={(e) => { e.stopPropagation(); onEdit(recipe) }}
                  className="text-muted-foreground hover:text-primary h-7 w-7 p-0"
                  title="Edit recipe"
                >
                  <Edit size={13} />
                </Button>
              )}
              {onDelete && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={(e) => { e.stopPropagation(); onDelete(recipe.id) }}
                  className="text-muted-foreground hover:text-destructive h-7 w-7 p-0"
                  title="Delete recipe"
                >
                  <Trash2 size={13} />
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Star rating */}
        <div className="mt-2">
          <StarRating
            rating={recipe.rating}
            onRatingChange={onRatingChange ? (rating) => onRatingChange(recipe.id, rating) : undefined}
            readonly={!onRatingChange}
            size="sm"
          />
        </div>

        {/* Action buttons */}
        {(onChefMode || onSuggest) && (
          <div className="mt-2 flex gap-1.5">
            {onChefMode && (
              <Button
                variant="default"
                size="sm"
                onClick={(e) => { e.stopPropagation(); onChefMode(recipe) }}
                className={`h-8 text-xs font-medium ${onSuggest ? "flex-1" : "w-full"}`}
              >
                <ChefHat size={13} className="mr-1.5" />
                Start cooking
              </Button>
            )}
            {onSuggest && (
              <Button
                variant="outline"
                size="sm"
                onClick={(e) => { e.stopPropagation(); onSuggest(recipe) }}
                className={`h-8 text-xs font-medium border-primary/30 text-primary hover:bg-primary/5 ${onChefMode ? "flex-shrink-0 px-3" : "w-full"}`}
                title="Get AI suggestions"
              >
                <Sparkles size={13} className={onChefMode ? "" : "mr-1.5"} />
                {!onChefMode && "Suggest improvements"}
              </Button>
            )}
          </div>
        )}
      </CardHeader>
    </Card>
  )
}
