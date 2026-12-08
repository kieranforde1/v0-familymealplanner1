import { describe, expect, it } from "vitest"
import { noteAsText, noteForClaude, noteTotal, ocadoSearchUrl, swapsForClaude } from "@/lib/ocado/quick-list-text"
import type { NoteItem, PickedOption } from "@/lib/ocado/quick-list"

const milk: PickedOption = { productId: "p1", name: "Ocado Whole Milk 4 Pints", packs: 2, costPence: 290, unitPrice: "£0.64/l", leftover: null, url: "https://www.ocado.com/products/milk" }
const item = (name: string): NoteItem => ({ line: name, name, amount: "1 pack", note: null, question: null, status: "ok", choice: null, options: [], reason: "" })

describe("quick list text", () => {
  it("lists picks and things to search for", () => {
    const picks = [{ item: item("milk"), pick: milk }, { item: item("bin bags"), pick: null }]
    expect(noteTotal(picks)).toBe(290)
    expect(noteAsText(picks)).toBe("- 2 × Ocado Whole Milk 4 Pints (£2.90)\n- bin bags, 1 pack (search)")
    const prompt = noteForClaude(picks)
    expect(prompt).toContain("- 2 × Ocado Whole Milk 4 Pints — https://www.ocado.com/products/milk")
    expect(prompt).toContain("- bin bags, about 1 pack: search for it")
    expect(prompt).toContain("don't check out")
  })

  it("writes swaps and search links", () => {
    const prompt = swapsForClaude([{ name: "Brand Milk", quantity: 1, costPence: 300, kind: "cheaper", swap: milk, savingPence: 10, reason: "" }])
    expect(prompt).toContain('- Replace "Brand Milk" with 2 × Ocado Whole Milk 4 Pints — https://www.ocado.com/products/milk')
    expect(ocadoSearchUrl("kids' yoghurts & fruit")).toBe("https://www.ocado.com/search?entry=kids'%20yoghurts%20%26%20fruit")
  })
})
