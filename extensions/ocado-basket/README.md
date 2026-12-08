# Meal Planner → Ocado (Chrome extension)

Takes the newest basket from the meal planner and, in your logged-in ocado.com
tab, finds products for ingredients that don't have any yet and adds the chosen
products to your Ocado basket.

**Status: scaffold.** Everything except the two functions in `ocado-adapter.js`
works. Those need Ocado's own search and add-to-basket requests, which can only
be found from a logged-in browser (see below). Until then, use the meal planner's
**Copy product search** and **Copy basket list** buttons with Claude in Chrome.

## Install

1. In Vercel, set `OCADO_EXTENSION_TOKEN` to a random string of at least 32
   characters (`openssl rand -hex 32`) and redeploy.
2. In Chrome, open `chrome://extensions`, turn on Developer mode, click
   **Load unpacked** and choose this folder.
3. Open the extension's **Options**, enter the meal planner's address and the
   token, and allow access when Chrome asks.

## Use

1. In the meal planner, open **Shopping list → Ocado basket** and check the plan.
2. Open ocado.com in a tab and log in.
3. Click the extension: **Find products** fills in missing ingredients, then
   check the choices in the meal planner; **Add to Ocado basket** adds them.

## Finishing `ocado-adapter.js`

1. Log in to ocado.com in Chrome, open DevTools → Network, filter by Fetch/XHR.
2. Search for something (e.g. "olive oil"). Find the request that returns the
   results as JSON. Note its URL, method, headers and where each product's id,
   name, pack size, price, offer and availability are in the response.
3. Click **Add** on a product. Note that request too: URL, method, body, and any
   token header (often a CSRF token read from a cookie or a `<meta>` tag).
4. Fill in `searchProducts` and `addToBasket` with those requests. Both run
   inside the Ocado tab, so `fetch` sends your Ocado cookies.

Automating your own account like this is probably against Ocado's terms, and
Ocado can change these requests at any time. Keep all Ocado-specific code in
`ocado-adapter.js`.
