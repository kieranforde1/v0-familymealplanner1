"use client"

import { useState, useMemo } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Search } from "@/components/ui/icons"

interface EmojiPickerProps {
  value: string
  onChange: (emoji: string) => void
  label?: string
}

const FOOD_EMOJIS = [
  // Main dishes
  "🍝",
  "🥘",
  "🍕",
  "🥗",
  "🍲",
  "🥙",
  "🍛",
  "🍜",
  "🥪",
  "🌮",
  "🍳",
  "🥞",
  "🍔",
  "🌭",
  "🥓",
  "🍖",
  "🍗",
  "🥩",
  "🍤",
  "🦐",
  "🦀",
  "🐟",
  "🍣",
  "🍱",
  // Sides & snacks
  "🍟",
  "🥨",
  "🧀",
  "🥖",
  "🍞",
  "🥯",
  "🧈",
  "🥚",
  "🍳",
  "🥐",
  "🧇",
  "🥮",
  // Vegetables & fruits
  "🥕",
  "🌽",
  "🥒",
  "🍅",
  "🥑",
  "🍆",
  "🥔",
  "🧅",
  "🧄",
  "🌶️",
  "🥬",
  "🥦",
  "🍎",
  "🍊",
  "🍋",
  "🍌",
  "🍇",
  "🍓",
  "🫐",
  "🍑",
  "🥭",
  "🍍",
  "🥝",
  "🍈",
  // Desserts & sweets
  "🍰",
  "🎂",
  "🧁",
  "🍪",
  "🍩",
  "🍫",
  "🍬",
  "🍭",
  "🍮",
  "🍯",
  "🥧",
  "🍨",
  // Beverages
  "☕",
  "🍵",
  "🧃",
  "🥤",
  "🍷",
  "🍺",
  "🥛",
  "🧋",
  "🍹",
  "🍸",
  "🥃",
  "🍾",
  // International
  "🍜",
  "🍱",
  "🍙",
  "🍘",
  "🥟",
  "🥠",
  "🧆",
  "🫔",
  "🥘",
  "🍛",
  "🍝",
  "🥗",
]

export function EmojiPicker({ value, onChange, label = "Recipe Icon" }: EmojiPickerProps) {
  const [search, setSearch] = useState("")
  const [open, setOpen] = useState(false)

  const filteredEmojis = useMemo(() => {
    if (!search) return FOOD_EMOJIS

    // Simple search by emoji name/description
    const searchLower = search.toLowerCase()
    const emojiNames: Record<string, string[]> = {
      "🍝": ["pasta", "spaghetti", "noodles"],
      "🥘": ["stew", "curry", "casserole", "pot"],
      "🍕": ["pizza", "italian"],
      "🥗": ["salad", "healthy", "vegetables"],
      "🍲": ["soup", "hot pot", "stew"],
      "🥙": ["wrap", "pita", "sandwich"],
      "🍛": ["curry", "rice", "indian"],
      "🍜": ["ramen", "noodles", "soup", "asian"],
      "🥪": ["sandwich", "sub"],
      "🌮": ["taco", "mexican"],
      "🍳": ["eggs", "fried", "breakfast"],
      "🥞": ["pancakes", "breakfast"],
      "🍔": ["burger", "hamburger"],
      "🌭": ["hot dog", "sausage"],
      "🥓": ["bacon", "breakfast"],
      "🍖": ["meat", "steak"],
      "🍗": ["chicken", "poultry"],
      "🥩": ["steak", "beef", "meat"],
      "🍤": ["shrimp", "seafood"],
      "🦐": ["prawn", "seafood"],
      "🦀": ["crab", "seafood"],
      "🐟": ["fish", "seafood"],
      "🍣": ["sushi", "japanese"],
      "🍱": ["bento", "japanese", "lunch"],
      "🍰": ["cake", "dessert", "sweet"],
      "🎂": ["birthday cake", "celebration"],
      "🧁": ["cupcake", "dessert"],
      "🍪": ["cookie", "dessert"],
      "🍩": ["donut", "dessert"],
      "☕": ["coffee", "drink"],
      "🍵": ["tea", "drink"],
      "🥛": ["milk", "drink"],
      "🍷": ["wine", "drink"],
      "🍺": ["beer", "drink"],
    }

    return FOOD_EMOJIS.filter((emoji) => {
      const names = emojiNames[emoji] || []
      return names.some((name) => name.includes(searchLower)) || emoji.includes(search)
    })
  }, [search])

  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline" className="w-full justify-start text-left font-normal bg-transparent">
            <span className="text-2xl mr-2">{value}</span>
            <span className="text-muted-foreground">Click to change emoji</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-80 p-0" align="start">
          <div className="p-3 border-b">
            <div className="relative">
              <Search size={16} className="absolute left-2 top-2.5 text-muted-foreground" />
              <Input
                placeholder="Search emojis..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8"
              />
            </div>
          </div>
          <div className="p-3 max-h-64 overflow-y-auto">
            <div className="grid grid-cols-8 gap-1">
              {filteredEmojis.map((emoji) => (
                <Button
                  key={emoji}
                  variant={value === emoji ? "default" : "ghost"}
                  size="sm"
                  className="h-10 w-10 p-0 text-lg"
                  onClick={() => {
                    onChange(emoji)
                    setOpen(false)
                  }}
                >
                  {emoji}
                </Button>
              ))}
            </div>
            {filteredEmojis.length === 0 && (
              <div className="text-center text-muted-foreground py-4">No emojis found</div>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}
