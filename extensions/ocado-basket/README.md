# Meal Planner → Ocado (Chrome extension)

Takes the newest basket from the meal planner and, in your logged-in ocado.com
tab, finds products for ingredients that don't have any yet and adds the chosen
products to your Ocado basket.

**Status:** both buttons use the requests Ocado's own site makes (captured
December 2026). **Add to Ocado basket** reads what's already in the basket and
tops up: each product ends at whichever is larger, what's there or what the
plan needs. It never lowers a quantity; anything it couldn't add is listed.
Ticked regulars (from the basket screen in the meal planner) are added too,
found on Ocado by name; ones a recipe ingredient already covers are left out.
If Ocado changes its site, the meal planner's **Copy basket list** button with
Claude in Chrome still works.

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
