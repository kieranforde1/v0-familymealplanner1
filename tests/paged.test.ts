import { describe, expect, it } from "vitest"
import { selectAll, selectIn } from "@/lib/supabase/paged"

describe("selectAll", () => {
  it("keeps reading pages until a short one", async () => {
    const rows = Array.from({ length: 2345 }, (_, i) => i)
    const asked: [number, number][] = []
    const all = await selectAll(async (from, to) => {
      asked.push([from, to])
      return { data: rows.slice(from, to + 1), error: null }
    })
    expect(all).toEqual(rows)
    expect(asked).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ])
  })

  it("asks once more after an exactly full page", async () => {
    let calls = 0
    const all = await selectAll(async (from) => {
      calls++
      return { data: from === 0 ? Array(1000).fill(1) : [], error: null }
    })
    expect(all.length).toBe(1000)
    expect(calls).toBe(2)
  })

  it("throws the error", async () => {
    await expect(selectAll(async () => ({ data: null, error: new Error("boom") }))).rejects.toThrow("boom")
  })
})

describe("selectIn", () => {
  it("splits a long list into chunks without repeats and joins the rows", async () => {
    const values = [...Array.from({ length: 250 }, (_, i) => `p${i}`), "p0", "p1"]
    const sizes: number[] = []
    const rows = await selectIn(values, async (chunk) => {
      sizes.push(chunk.length)
      return { data: chunk.map((name) => ({ name })), error: null }
    })
    expect(sizes).toEqual([100, 100, 50])
    expect(rows.length).toBe(250)
  })

  it("makes no request for an empty list", async () => {
    let calls = 0
    expect(await selectIn([], async () => (calls++, { data: [], error: null }))).toEqual([])
    expect(calls).toBe(0)
  })
})
