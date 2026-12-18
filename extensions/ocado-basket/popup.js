// Fetches the newest basket from the meal planner. Then, in the open
// ocado.com tab, either looks up products for ingredients that have none, or
// adds the chosen products to the basket.

const $ = (id) => document.getElementById(id)
let settings = {}
let run = null
let regulars = []

async function app(path, init = {}) {
  const res = await fetch(`${settings.appUrl}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${settings.token}`, ...(init.headers ?? {}) },
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error ?? `Meal planner returned ${res.status}`)
  return body.data
}

async function ocadoTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (!tab?.url?.startsWith("https://www.ocado.com/")) throw new Error("Open ocado.com in this tab first (and log in).")
  return tab
}

// Runs a function from ocado-adapter.js inside the Ocado tab
async function inOcado(tab, name, arg) {
  // The page's own context ("MAIN"), so the adapter can read the page's security token
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["ocado-adapter.js"], world: "MAIN" })
  const [result] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    world: "MAIN",
    func: (fn, a) => window.__mealPlannerOcado[fn](a),
    args: [name, arg],
  })
  return result.result
}

function setBusy(busy) {
  $("find").disabled = busy
  $("add").disabled = busy
}

function render() {
  const items = Array.isArray(run?.items) ? run.items : []
  const toBuy = items.filter((i) => !i.skip)
  const ready = toBuy.filter((i) => i.choice)
  const missing = toBuy.filter((i) => !i.choice)
  const total = ready.reduce((s, i) => s + i.choice.costPence, 0)
  const regularsPence = regulars.reduce((s, r) => s + r.pence, 0)
  $("summary").textContent = `${ready.length} items${regulars.length ? ` + ${regulars.length} regulars` : ""}, £${((total + regularsPence) / 100).toFixed(2)}${missing.length ? ` · ${missing.length} without a product` : ""}`
  $("items").innerHTML = ""
  for (const i of ready) {
    const li = document.createElement("li")
    li.textContent = `${i.choice.packs} × ${i.choice.name}`
    $("items").append(li)
  }
  for (const r of regulars) {
    const li = document.createElement("li")
    li.textContent = `${r.quantity} × ${r.name} (regular)`
    $("items").append(li)
  }
  $("find").hidden = missing.length === 0
  $("find").textContent = `Find products for ${missing.length} ingredient(s)`
  $("add").hidden = ready.length === 0 && regulars.length === 0
}

async function load() {
  settings = await chrome.storage.local.get(["appUrl", "token"])
  if (!settings.appUrl || !settings.token) {
    $("summary").textContent = "Set the meal planner address and token in the extension's options first."
    return
  }
  settings.appUrl = settings.appUrl.replace(/\/+$/, "")
  try {
    run = await app("/api/ocado/plan")
  } catch (e) {
    $("summary").textContent =
      e.message === "No basket yet"
        ? "No basket yet. Open Shopping list → Ocado basket in the meal planner first."
        : e.message
    return
  }
  // Ticked regulars from the meal planner, except ones a recipe ingredient already covers
  const items = Array.isArray(run?.items) ? run.items : []
  const keys = new Set(items.map((i) => i.ingredientKey))
  regulars = ((await app("/api/ocado/regulars").catch(() => [])) ?? []).filter(
    (r) => r.included && (!r.ingredientKey || !keys.has(r.ingredientKey)),
  )
  render()
}

$("find").addEventListener("click", async () => {
  setBusy(true)
  try {
    const tab = await ocadoTab()
    const items = Array.isArray(run?.items) ? run.items : []
    const missing = items.filter((i) => !i.skip && !i.choice)
    for (const [n, item] of missing.entries()) {
      $("status").textContent = `Searching ${n + 1}/${missing.length}: ${item.name}`
      const products = await inOcado(tab, "searchProducts", item.name)
      if (products?.length) {
        await app("/api/ocado/products", { method: "POST", body: JSON.stringify({ ingredientKey: item.ingredientKey, products, check: true }) })
      }
    }
    run = await app("/api/ocado/plan", { method: "POST", body: JSON.stringify({ listId: run.shopping_list_id, runId: run.id }) })
    $("status").textContent = "Done. Check the choices in the meal planner before adding to the basket."
    render()
  } catch (e) {
    $("status").textContent = e.message
  } finally {
    setBusy(false)
  }
})

$("add").addEventListener("click", async () => {
  setBusy(true)
  try {
    const tab = await ocadoTab()
    const items = Array.isArray(run?.items) ? run.items : []
    const lines = items
      .filter((i) => !i.skip && i.choice)
      .map((i) => ({ sku: i.choice.sku, url: i.choice.url, name: i.choice.name, quantity: i.choice.packs }))
      .concat(regulars.map((r) => ({ sku: null, url: null, name: r.name, quantity: r.quantity })))
    $("status").textContent = "Adding…"
    const result = await inOcado(tab, "addToBasket", lines)
    const added = result?.added ?? 0
    const failed = result?.failed ?? []
    const there = result?.alreadyThere ?? []
    if ((added > 0 || there.length > 0) && run.status !== "bought") {
      await app(`/api/ocado/plan/${run.id}`, { method: "PATCH", body: JSON.stringify({ status: "pushed" }) })
      run.status = "pushed"
    }
    if (added === 0 && there.length === 0) {
      $("status").textContent = failed.length ? `Couldn't add to basket: ${failed.join(", ")}.` : "Nothing to add."
      return
    }
    $("status").textContent = [
      failed.length ? `Added ${added}, except: ${failed.join(", ")}.` : added ? "All added." : "",
      there.length ? `Already enough in the basket: ${there.join(", ")}.` : "",
      "Check the basket on Ocado.",
    ].filter(Boolean).join(" ")
  } catch (e) {
    $("status").textContent = e.message
  } finally {
    setBusy(false)
  }
})

load().catch((e) => ($("summary").textContent = e.message))
