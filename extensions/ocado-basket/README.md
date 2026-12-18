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

## Maintaining `ocado-adapter.js`

All Ocado-specific requests live in `ocado-adapter.js` (`searchProducts`,
`basketQuantities` and `addToBasket`), running inside the `ocado.com` tab so
`fetch` uses your logged-in cookies and `window.__INITIAL_STATE__.session.csrf`.

If Ocado changes its site endpoints:

1. Log in to ocado.com in Chrome, open DevTools → Network, filter by Fetch/XHR.
2. Search for an ingredient (e.g. "olive oil") and inspect the search JSON
   request (`productId`, `name`, `packSizeDescription`, `price`, `promoPrice`,
   `promotions`, `available`).
3. Click **Add** on a product and inspect the cart update request (URL, method,
   payload and `x-csrf-token` header).
4. Update the matching paths/fields in `ocado-adapter.js` and reload the
   unpacked extension at `chrome://extensions`.

Automating your own account like this may conflict with Ocado's terms, and
Ocado can change these requests at any time. Keep all Ocado-specific code in
`ocado-adapter.js`.
