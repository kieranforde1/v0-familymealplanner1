// Supabase returns at most 1,000 rows per request, and a long `.in()` list makes a URL too long
// for the API gateway. These read everything a page or a chunk at a time. Server only.

type Result<T> = PromiseLike<{ data: T[] | null; error: unknown }>

const PAGE = 1000

/** Every row: `page(from, to)` must apply `.range(from, to)` to a query with a stable `.order()` */
export async function selectAll<T>(page: (from: number, to: number) => Result<T>): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1)
    if (error) throw error
    out.push(...(data ?? []))
    if (!data || data.length < PAGE) return out
  }
}

/** Runs `run` for each chunk of `values` (for `.in()` filters) and joins the rows */
export async function selectIn<T>(values: string[], run: (chunk: string[]) => Result<T>, size = 100): Promise<T[]> {
  const unique = Array.from(new Set(values))
  const chunks: string[][] = []
  for (let i = 0; i < unique.length; i += size) chunks.push(unique.slice(i, i + size))
  const results = await Promise.all(
    chunks.map(async (c) => {
      const { data, error } = await run(c)
      if (error) throw error
      return data ?? []
    }),
  )
  return results.flat()
}
