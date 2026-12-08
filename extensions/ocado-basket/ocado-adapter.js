// Everything that talks to Ocado lives here, so when Ocado changes its site
// only this file needs updating. It runs inside the ocado.com tab, so requests
// go out as the logged-in user, from Ocado's own page.
//
// NOT FINISHED: Ocado has no public API, and its site couldn't be inspected
// while this was written. Fill in the two functions after the DevTools check
// described in README.md.

;(() => {
  if (window.__mealPlannerOcado) return

  /**
   * Search Ocado for an ingredient.
   * @param {string} term  e.g. "olive oil"
   * @returns {Promise<Array<{sku: string, name: string, url: string, pack_size: string, price: number,
   *   multibuy_count?: number|null, multibuy_price_pence?: number|null, available?: boolean}>>}
   *   price in pounds; pack_size as Ocado shows it ("4 x 400g"). Return at most ~8 results.
   */
  async function searchProducts(term) {
    // TODO: replace with the search request found in DevTools, e.g.
    //   const res = await fetch(`/api/…?term=${encodeURIComponent(term)}`, { credentials: "include" })
    //   const json = await res.json()
    //   return json.products.slice(0, 8).map((p) => ({ sku: p.id, name: p.name, url: `https://www.ocado.com/products/${p.id}`,
    //     pack_size: p.size, price: p.price.amount, available: p.available }))
    throw new Error("searchProducts isn't set up yet: see extensions/ocado-basket/README.md")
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
