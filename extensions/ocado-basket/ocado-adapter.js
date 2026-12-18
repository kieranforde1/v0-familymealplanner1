// Everything that talks to Ocado lives here, so when Ocado changes its site
// only this file needs updating. It runs inside the ocado.com tab, so requests
// go out as the logged-in user, from Ocado's own page.
//
// Both functions use the requests Ocado's own site makes (captured December
// 2026): search, product details (for what's in the basket) and apply-quantity.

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

  // The token Ocado's site sends with changes (x-csrf-token)
  function csrfToken() {
    // Where Ocado's site keeps it (December 2026)
    const known = window.__INITIAL_STATE__?.session?.csrf
    if (typeof known === "string" && known) return known
    const cookie = document.cookie.split("; ").find((c) => /csrf|xsrf/i.test(c.split("=")[0]))
    if (cookie) return decodeURIComponent(cookie.split("=").slice(1).join("="))
    const meta = document.querySelector('meta[name*="csrf" i]')
    if (meta?.content) return meta.content
    // The page's own state objects (e.g. window.__…State__)
    const seen = new Set()
    const find = (o, depth) => {
      if (!o || typeof o !== "object" || seen.has(o) || depth > 6) return null
      seen.add(o)
      for (const k of Object.keys(o)) {
        let v
        try {
          v = o[k]
        } catch {
          continue
        }
        if (/csrf/i.test(k) && typeof v === "string" && v.length >= 8) return v
        if (/csrf/i.test(k) && v && typeof v === "object" && typeof v.token === "string") return v.token
        const found = find(v, depth + 1)
        if (found) return found
      }
      return null
    }
    for (const k of Object.keys(window).filter((k) => /csrf|__.*state/i.test(k))) {
      if (/csrf/i.test(k) && typeof window[k] === "string") return window[k]
      const found = find(window[k], 0)
      if (found) return found
    }
    return null
  }

  async function api(path, method, body) {
    const token = csrfToken()
    if (!token) throw new Error("couldn't find Ocado's security token on the page; reload ocado.com and try again")
    const res = await fetch(path, {
      method,
      credentials: "include",
      headers: { ...API_HEADERS, "content-type": "application/json; charset=utf-8", "x-csrf-token": token },
      body: JSON.stringify(body),
    })
    if (!res.ok) throw new Error(`Ocado returned ${res.status}`)
    return res.json()
  }

  // How many of each product are in the basket now
  async function basketQuantities(ids) {
    const json = await api("/api/webproductpagews/v6/products", "PUT", ids)
    const list = Array.isArray(json) ? json : json.products ?? []
    return new Map(list.map((p) => [p.productId, Number(p.quantityInBasket ?? 0)]))
  }

  // Quantities from the basket Ocado sends back after a change
  function quantitiesIn(cart) {
    const out = new Map()
    for (const group of cart?.basketUpdateResult?.itemGroups ?? []) {
      for (const item of group.items ?? []) out.set(item.productId, Number(item.quantity ?? 0))
    }
    return out
  }

  const APPLY = "/api/cart/v1/carts/active/apply-quantity?cartProductSorting=CATEGORIES"

  const norm = (t) => String(t ?? "").toLowerCase().replace(/[^a-z0-9.]+/g, " ").trim()

  // Ocado's product id for a product known only by name (e.g. a regular from past
  // orders, whose name may include the pack size: "Ocado Milk 4 Pints 2.272L")
  async function findByName(name) {
    const want = norm(name)
    const found = await searchProducts(name)
    const withPack = found.find((p) => norm(`${p.name} ${p.pack_size}`) === want)
    if (withPack) return withPack.sku
    // Same name in more than one size: don't guess
    const sameName = found.filter((p) => norm(p.name) === want)
    if (sameName.length) return sameName.length === 1 ? sameName[0].sku : null
    const close = found.filter((p) => want.startsWith(norm(p.name)) && want.includes(norm(p.pack_size)))
    return close.length === 1 ? close[0].sku : null
  }

  /**
   * Put the plan's products in the basket, topping up: each product ends up at
   * whichever is larger, what's already there or what the plan needs. Never
   * lowers a quantity or removes anything. Ocado's request sets a product's
   * quantity; in case it ever adds instead, the first change to a product that's
   * already in the basket is checked against the basket Ocado sends back.
   * @param {Array<{sku: string|null, url: string|null, name: string, quantity: number}>} lines
   *   Lines without a sku are looked up on Ocado by name.
   * @returns {Promise<{added: number, failed: string[], alreadyThere: string[]}>}
   */
  async function addToBasket(lines) {
    let added = 0
    const failed = []
    const alreadyThere = []
    const want = new Map()
    const names = new Map()
    for (const line of lines) {
      const n = Math.max(0, Math.round(Number(line.quantity) || 0))
      if (n > 0 && !line.sku) {
        try {
          line.sku = await findByName(line.name)
        } catch {
          line.sku = null
        }
        if (!line.sku) failed.push(`${line.name} (not found on Ocado by that name, or more than one size)`)
      }
      if (n > 0 && line.sku) {
        want.set(line.sku, (want.get(line.sku) ?? 0) + n)
        names.set(line.sku, line.name)
      }
    }
    if (want.size === 0) return { added, failed, alreadyThere }

    let current
    try {
      current = await basketQuantities([...want.keys()])
    } catch (e) {
      return { added, failed: [...failed, ...[...want.keys()].map((id) => `${names.get(id)} (${e.message})`)], alreadyThere }
    }

    const send = async (items) => quantitiesIn(await api(APPLY, "POST", items))
    const check = (result, id, expected) => {
      if (result.get(id) !== expected) {
        failed.push(`${names.get(id)} (basket shows ${result.get(id) ?? 0}, expected ${expected})`)
        return false
      }
      added += 1
      return true
    }

    // Not in the basket yet: setting and adding are the same thing
    const fresh = [...want].filter(([id]) => !current.get(id))
    if (fresh.length) {
      try {
        const result = await send(fresh.map(([productId, quantity]) => ({ productId, quantity })))
        for (const [id, n] of fresh) check(result, id, n)
      } catch (e) {
        for (const [id] of fresh) failed.push(`${names.get(id)} (${e.message})`)
      }
    }

    // Already in the basket: enough there, or top up to what the plan needs
    let adds = false
    let checked = false
    for (const [id, n] of want) {
      const have = current.get(id) ?? 0
      if (!have) continue
      if (have >= n) {
        alreadyThere.push(`${names.get(id)} (${have} in basket)`)
        continue
      }
      try {
        const result = await send([{ productId: id, quantity: adds ? n - have : n }])
        if (!checked && result.get(id) === have + n) {
          // It added instead of setting: take the extra back off, and send differences from now on
          adds = true
          check(await send([{ productId: id, quantity: -have }]), id, n)
        } else check(result, id, n)
        checked = true
      } catch (e) {
        failed.push(`${names.get(id)} (${e.message})`)
      }
    }
    return { added, failed, alreadyThere }
  }

  window.__mealPlannerOcado = { searchProducts, addToBasket }
})()
