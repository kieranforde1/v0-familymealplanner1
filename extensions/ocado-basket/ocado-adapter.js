// Everything that talks to Ocado lives here, so when Ocado changes its site
// only this file needs updating. It runs inside the ocado.com tab, so requests
// go out as the logged-in user, from Ocado's own page.
//
// searchProducts uses the request Ocado's search page makes (captured from the
// site in December 2026). addToBasket isn't finished: it needs the body of
// Ocado's add-to-basket request (see README.md).

;(() => {
  if (window.__mealPlannerOcado) return

  // Headers Ocado's own site sends with its API calls
  const API_HEADERS = { accept: "application/json; charset=utf-8", "ecom-request-source": "web" }

  // "Buy any 2 for £20" → { count: 2, pricePence: 2000 }; "3 for 2" → 3 for the price of 2
  function multibuy(description, unitPence) {
    const text = String(description ?? "")
    let m = text.match(/(\d+)\s+for\s+£\s*(\d+(?:\.\d{1,2})?)/i)
    if (m) return { count: Number(m[1]), pricePence: Math.round(Number(m[2]) * 100) }
    m = text.match(/(\d+)\s+for\s+(\d+)p\b/i)
    if (m) return { count: Number(m[1]), pricePence: Number(m[2]) }
    m = text.match(/\b(\d+)\s+for\s+(\d+)\b(?!\s*p)/i)
    if (m && Number(m[2]) < Number(m[1])) return { count: Number(m[1]), pricePence: Number(m[2]) * unitPence }
    return null
  }

  /**
   * Search Ocado for an ingredient.
   * @param {string} term  e.g. "olive oil"
   * @returns {Promise<Array<{sku: string, name: string, url: string, pack_size: string, price: number,
   *   multibuy_count?: number|null, multibuy_price_pence?: number|null, available?: boolean}>>}
   *   price in pounds (the offer price when there is one); sku is Ocado's product id. At most 12 results.
   */
  async function searchProducts(term) {
    const params = new URLSearchParams({
      includeAdditionalPageInfo: "false",
      maxPageSize: "40",
      maxProductsToDecorate: "20",
      q: term,
      tag: "web",
    })
    const res = await fetch(`/api/webproductpagews/v6/product-pages/search?${params}`, {
      credentials: "include",
      headers: API_HEADERS,
    })
    if (!res.ok) throw new Error(`Ocado search for "${term}" failed (${res.status})`)
    const json = await res.json()
    // Your favourites first, then Ocado's order of relevance, then sponsored ones
    const rank = { favorite: 0, cluster: 1, featured: 2 }
    const groups = [...(json.productGroups ?? [])].sort((a, b) => (rank[a.type] ?? 1) - (rank[b.type] ?? 1))
    const seen = new Set()
    const out = []
    for (const group of groups) {
      for (const p of group.decoratedProducts ?? []) {
        if (!p?.productId || seen.has(p.productId) || !p.packSizeDescription || !p.price?.amount) continue
        seen.add(p.productId)
        const price = Number(p.promoPrice?.amount ?? p.price.amount)
        const deal = (p.promotions ?? []).map((x) => multibuy(x.description, Math.round(price * 100))).find(Boolean)
        out.push({
          sku: p.productId,
          name: p.name,
          url: `https://www.ocado.com/search?q=${encodeURIComponent(p.name)}`,
          pack_size: p.packSizeDescription,
          price,
          multibuy_count: deal?.count ?? null,
          multibuy_price_pence: deal?.pricePence ?? null,
          available: p.available !== false,
        })
        if (out.length >= 12) return out
      }
    }
    return out
  }

  /**
   * Add products to the basket. Adds to what's there; never removes anything.
   * @param {Array<{sku: string|null, url: string|null, name: string, quantity: number}>} lines
   * @returns {Promise<{failed: string[]}>} names of products that couldn't be added
   */
  async function addToBasket(lines) {
    const failed = []
    for (const line of lines) {
      if (!line.sku) {
        failed.push(`${line.name} (no Ocado id)`)
        continue
      }
      try {
        // TODO: replace with the add-to-basket request found in DevTools. It may
        // need a CSRF token from the page or a cookie; copy what the site sends.
        throw new Error("addToBasket isn't set up yet: see extensions/ocado-basket/README.md")
      } catch (e) {
        failed.push(`${line.name} (${e.message})`)
      }
    }
    return { failed }
  }

  window.__mealPlannerOcado = { searchProducts, addToBasket }
})()
