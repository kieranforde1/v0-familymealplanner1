"use client"

import { useState } from "react"
import { cn } from "@/lib/utils"

interface StarRatingProps {
  rating: number | null
  onRatingChange?: (rating: number | null) => void
  readonly?: boolean
  size?: "sm" | "md" | "lg"
  showClear?: boolean
}

export function StarRating({
  rating,
  onRatingChange,
  readonly = false,
  size = "md",
  showClear = false,
}: StarRatingProps) {
  const [hoverRating, setHoverRating] = useState<number | null>(null)

  const sizeClasses = {
    sm: "text-sm",
    md: "text-lg",
    lg: "text-2xl",
  }

  const handleClick = (star: number, e: React.MouseEvent) => {
    e.stopPropagation()
    if (readonly || !onRatingChange) return
    // If clicking the same star, clear the rating
    if (rating === star) {
      onRatingChange(null)
    } else {
      onRatingChange(star)
    }
  }

  const displayRating = hoverRating ?? rating ?? 0

  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          disabled={readonly}
          onClick={(e) => handleClick(star, e)}
          onMouseEnter={() => !readonly && setHoverRating(star)}
          onMouseLeave={() => !readonly && setHoverRating(null)}
          className={cn(
            sizeClasses[size],
            "transition-colors leading-none",
            readonly ? "cursor-default" : "cursor-pointer hover:scale-110",
            star <= displayRating ? "text-yellow-400" : "text-muted-foreground/30"
          )}
          aria-label={`Rate ${star} star${star > 1 ? "s" : ""}`}
        >
          ★
        </button>
      ))}
      {showClear && rating && !readonly && onRatingChange && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onRatingChange(null)
          }}
          className="ml-1 text-xs text-muted-foreground hover:text-foreground"
        >
          ×
        </button>
      )}
    </div>
  )
}
