// Fetches the newest basket from the meal planner. Then, in the open
// ocado.com tab, either looks up products for ingredients that have none, or
// adds the chosen products to the basket.

const $ = (id) => document.getElementById(id)
let settings = {}
let run = null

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

function render() {
  const toBuy = run.items.filter((i) => !i.skip)
  const ready = toBuy.filter((i) => i.choice)
  const missing = toBuy.filter((i) => !i.choice)
  const total = ready.reduce((s, i) => s + i.choice.costPence, 0)
  $("summary").textContent = `${ready.length} items, £${(total / 100).toFixed(2)}${missing.length ? ` · ${missing.length} without a product` : ""}`
  $("items").innerHTML = ""
  for (const i of ready) {
    const li = document.createElement("li")
    li.textContent = `${i.choice.packs} × ${i.choice.name}`
    $("items").append(li)
  }
  $("find").hidden = missing.length === 0
  $("find").textContent = `Find products for ${missing.length} ingredient(s)`
  $("add").hidden = ready.length === 0
}

async function load() {
  settings = await chrome.storage.local.get(["appUrl", "token"])
  if (!settings.appUrl || !settings.token) {
    $("summary").textContent = "Set the meal planner address and token in the extension's options first."
    return
  }
  run = await app("/api/ocado/plan")
  render()
}

$("find").addEventListener("click", async () => {
  try {
    const tab = await ocadoTab()
    const missing = run.items.filter((i) => !i.skip && !i.choice)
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
  }
})

$("add").addEventListener("click", async () => {
  try {
    const tab = await ocadoTab()
    const lines = run.items
      .filter((i) => !i.skip && i.choice)
      .map((i) => ({ sku: i.choice.sku, url: i.choice.url, name: i.choice.name, quantity: i.choice.packs }))
    $("status").textContent = "Adding…"
    const result = await inOcado(tab, "addToBasket", lines)
    await app(`/api/ocado/plan/${run.id}`, { method: "PATCH", body: JSON.stringify({ status: "pushed" }) })
    const failed = result?.failed ?? []
    const there = result?.alreadyThere ?? []
    $("status").textContent = [
      failed.length ? `Added, except: ${failed.join(", ")}.` : "All added.",
      there.length ? `Already enough in the basket: ${there.join(", ")}.` : "",
      "Check the basket on Ocado.",
    ].filter(Boolean).join(" ")
  } catch (e) {
    $("status").textContent = e.message
  }
})

load().catch((e) => ($("summary").textContent = e.message))
