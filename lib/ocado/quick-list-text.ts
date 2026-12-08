// Text to copy from the quick list: a plain list, and instructions for Claude in Chrome.
// Client-safe (types only from quick-list.ts).

import type { BasketSuggestion, NoteItem, PickedOption } from "./quick-list"
import { formatPence } from "./select-product"

export function ocadoSearchUrl(name: string): string {
  return `https://www.ocado.com/search?entry=${encodeURIComponent(name)}`
}

export interface NotePick {
  item: NoteItem
  // The product chosen (the value rule's pick, or the person's), or null to search for it
  pick: PickedOption | null
}

export function noteTotal(picks: NotePick[]): number {
  return picks.reduce((sum, p) => sum + (p.pick?.costPence ?? 0), 0)
}

export function noteAsText(picks: NotePick[]): string {
  return picks
    .map(({ item, pick }) =>
      pick ? `- ${pick.packs} × ${pick.name} (${formatPence(pick.costPence)})` : `- ${item.name}, ${item.amount} (search)`,
    )
    .join("\n")
}

export function noteForClaude(picks: NotePick[]): string {
  const lines = picks.map(({ item, pick }) =>
    pick
      ? `- ${pick.packs} × ${pick.name}${pick.url ? ` — ${pick.url}` : ""}`
      : `- ${item.name}, about ${item.amount}: search for it and pick the cheapest per kg/litre/item that's a sensible size`,
  )
  return `On ocado.com, add these to my basket (I'm logged in). Add exactly the quantity shown; don't remove anything already in the basket and don't check out. If one is out of stock, skip it and tell me which.

${lines.join("\n")}`
}

export function swapsForClaude(swaps: BasketSuggestion[]): string {
  const lines = swaps.map(
    (s) => `- Replace "${s.name}" with ${s.swap.packs} × ${s.swap.name}${s.swap.url ? ` — ${s.swap.url}` : ""}`,
  )
  return `On ocado.com, in my basket (I'm logged in), make these swaps: remove the first item and add the second in the quantity shown. Don't change anything else and don't check out. If a replacement is out of stock, leave the original and tell me.

${lines.join("\n")}`
}
