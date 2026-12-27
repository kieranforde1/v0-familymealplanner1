# Family Meal Planner — Project Notes

## Stack
- **Frontend**: Next.js (App Router), Tailwind CSS, shadcn/ui
- **Database**: Supabase
- **Deployment**: Vercel, deploying from `main` branch
- **Package manager**: pnpm

## Environment Variables (set in Vercel)
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `ANTHROPIC_API_KEY` (for AI recipe features)
- `APP_PASSPHRASE` and `SESSION_SECRET` (the login gate, see `proxy.ts` and `lib/session.ts`)
- `CRON_SECRET` (the keep-alive job)
- `OCADO_EXTENSION_TOKEN` (optional: lets the Ocado browser extension and the Gmail Apps Script call `/api/ocado/*`; see `extensions/ocado-basket/README.md` and `integrations/gmail-ocado/README.md`)

## Database
All API routes use the service role key via `supabaseAdmin` in `lib/supabase/server.ts`. This bypasses RLS.

### Migrations
Migration scripts live in `scripts/`. Run them manually in the Supabase SQL editor in order:
- `001_create_tables.sql`
- `002_create_shopping_lists.sql`
- `003_disable_email_confirmation.sql`
- `004_add_rating_and_times_planned.sql`
- `005_add_recipe_versions.sql`
- `006_add_recipe_servings.sql`
- `007_add_recipe_calories.sql`
- `008_grant_access.sql`
- `009_ocado_basket.sql`
- `010_portions_pantry_qty_cart.sql`
- `011_basket_bought.sql`
- `012_orders_stock_meals.sql`
- `013_freezer_past_orders.sql`
- `014_receipt_lines.sql`
- `015_shop_receipts.sql`

### Types
`lib/supabase/database.types.ts` is generated from the schema and types `supabaseAdmin`. Regenerate it after a migration (Supabase MCP `generate_typescript_types`, or `supabase gen types typescript`). Builds type-check (`ignoreBuildErrors` is off), so a missing column shows up as a build error.

### Supabase schema grant requirement (from October 30, 2026)
Any new table created in the `public` schema must include explicit grants or it won't be accessible via the Data API (PostgREST/supabase-js). Always add to new table migration scripts:

```sql
ALTER TABLE your_table_name ENABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE your_table_name TO service_role;
```

Existing tables created before May 30, 2026 are unaffected.

## Keeping Supabase awake
Supabase's free tier auto-pauses a project after 7 days with no database activity. `vercel.json` defines a Cron Job that hits `GET /api/cron/keep-alive` (`app/api/cron/keep-alive/route.ts`) every two days, and `.github/workflows/keep-supabase-alive.yml` calls it daily using the `APP_URL` and `CRON_SECRET` repository secrets. Both send `Authorization: Bearer <CRON_SECRET>`. The route runs a trivial read query against the `recipes` table — enough to count as activity and prevent the pause. If this ever needs to move to a different schedule or endpoint, keep the interval comfortably under 7 days.

## Ocado basket
The shopping list's **Ocado basket** button (`components/ocado-basket.tsx`) works out what to buy on Ocado for each ingredient.
- `lib/utils/quantity.ts` parses free-text amounts into g / ml / counts; `lib/shopping/aggregate.ts` adds them up across recipes (the shopping list uses this too).
- `lib/ocado/select-product.ts` is the value rule: lowest price per unit, limited to products costing at most the cheapest option plus max(£ allowance, % allowance), with an overbuy cap for perishables. Allowances are per shelf life and editable in the UI (stored in `app_settings`).
- Products and which ones suit each ingredient are in `ocado_products` and `ingredient_product_links`; baskets in `basket_runs`.
- Ocado has no public API. Products get in via the review screen, a pasted JSON list (e.g. from Claude in Chrome), or the Chrome extension in `extensions/ocado-basket/`, whose `ocado-adapter.js` searches Ocado, tops up basket quantities, and adds ticked regulars inside a logged-in `ocado.com` tab.
- Ingredient categories come from `lib/utils/categorize.ts` (used by the recipe parser).
- Portions per recipe per week are stored on `shopping_list_recipes.portions`; shopping-list ticks are in `shopping_lists.in_cart` (synced across devices).
- Pantry items can carry a quantity (`pantry_items.qty`/`unit`): the basket buys only the shortfall, and **Mark as bought** adds long-life leftovers to the pantry and takes off what the recipes use (`/api/ocado/plan/[id]/bought`).
- Pasted products can be checked by Claude (`lib/ocado/match-products.ts`) to drop ones that aren't the ingredient.
- Usage-aware headroom: `loadWeeklyUsage` averages the last 12 weeks of lists; the "wks" setting lets a bigger pack cover that many weeks of usual use.
- Recipe cost per portion (`lib/ocado/recipe-cost.ts`, `/api/ocado/recipe-costs`) shows on recipe cards, pro rata from saved prices.
- Weekly planning suggests recipes that use up pantry leftovers.
- **Paste a list** (Shopping List page, `components/quick-list.tsx`): a pasted shopping note becomes Ocado products picked by the value rule, with questions where the note is vague (`/api/ocado/note`); the pasted basket page is checked for cheaper swaps (`/api/ocado/basket-check`). Both read `lib/ocado/quick-list.ts` and match against `lib/ocado/catalogue.ts` (saved products plus order history), and give text to copy for Claude in Chrome (`quick-list-text.ts`).
- Tests: `pnpm test` (vitest, `tests/`).

## Orders, stock and spending (from Ocado emails)
- `integrations/gmail-ocado/Code.gs` is a Google Apps Script the user runs in their own Gmail. It posts Ocado order emails to `POST /api/ocado/emails` and calls `POST /api/ocado/orders/refresh`.
- `lib/orders/parse-email.ts` reads confirmations, order changes, the delivery-day email ("Your upcoming Ocado delivery": what was picked, after offers, with substitutes) and receipts (doorstep returns). Fallback when it can't: `extract-with-claude.ts`. Email bodies are never stored; `ocado_emails` only records which were applied.
- Orders (`ocado_orders`) are matched by confirmation reference (survives a slot move), then order number, then delivery date. The latest confirmation wins until the delivery-day email arrives; that one wins over confirmations.
- `product_profiles`: what each product name is (ingredient key, spending category, storage, life in days, pack size, brand), from Claude once per name (`profile-products.ts`), editable later.
- `stock_items` are built from deliveries in the last 21 days (`syncStock`), with use-by = delivery date + life days. Hand-edited items are left alone; a newer delivery of the same product marks the older one `replaced`. Marking a planned recipe **Cooked** takes what it used out of stock (`useStockForRecipe`). The basket counts stock as well as the pantry.
- Spending page: `lib/orders/insights.ts` (pure, tested) for weekly spend, categories, price changes, own-label swaps, returns, regulars and waste; `/api/ocado/insights/summary` asks Claude for a short write-up. `planSpend` shows how much of the last 8 weeks' food spend was for the meal plan made in the 10 days before each delivery.
- Past orders from the Ocado account: the Stock page has a prompt for Claude in Chrome and a paste box; `lib/orders/past-orders.ts` reads the JSON, `applyPastOrder` saves it with `source = 'account'` (a delivery-day email for the same order wins).
- Receipts (PDFs): imported straight into the database (`source = 'receipt'`), with each line's `storage` (fridge/cupboard/freezer) and `use_by` from the receipt. A receipt is final: later confirmations, delivery-day emails and account imports for that date don't overwrite it. `syncStock` uses the receipt's use-by and freezer flag over the profile's estimate. Doorstep returns go in `ocado_order_returns`.
- Shop receipts (food bought in a shop, not on Ocado): **Add a receipt** on the Stock page (`components/shop-receipt.tsx`). A photo is shrunk and a long one cut into overlapping strips in the browser (`lib/orders/receipt-image.ts`); `/api/receipts/read` has Claude read it (`read-shop-receipt.ts`, tidied by `shop-receipt.ts`, pure and tested) without saving the file; after checking, `POST /api/receipts` saves it as an `ocado_orders` row with `store` set and `source = 'shop'`, profiles new products and syncs stock. `DELETE /api/receipts?id=` removes a shop trip. Only one Ocado order per date (`ocado_orders_ocado_delivery_date_key` is partial on `store = 'Ocado'`), so Ocado lookups in `db.ts` filter on `store`; the Ocado catalogue ignores shop trips.
- Freezer (`lib/orders/freezer.ts`, pure, tested): freezer items never get marked replaced or tidied away; they show under "Use soon" two weeks before their eat-by date (home-frozen 90 days, bought frozen with no date 180). Home-cooked meals are `stock_items` with `recipe_id` (quantity = portions). A planned meal with `shopping_list_recipes.from_freezer` needs nothing bought, and marking it eaten takes portions out of the freezer. Weekly planning suggests recipes for frozen ingredients and says when to take meat, fish or meals out to defrost.
- Meal slots: `recipes.meal_types`, and per planned recipe `meal_slot`, `times` (e.g. the same lunch 5 times) and `cooked_at`. Shopping amounts use `plannedPortions` in `lib/meals.ts`.

## Key Conventions
- **Units**: Ingredient amounts are converted to metric (g/ml) at parse time in `lib/utils/recipe-parser.ts`. The cooking view also does display-time conversion via `lib/utils/unit-conversion.ts` for any older recipes stored in imperial.
- **Servings**: Stored per recipe in the `recipes.servings` column. The cooking view scales ingredient amounts relative to this base. Always pass `servings` when creating or updating recipes via the API.
- **Cooking time**: Only extracted from metadata lines (not step text) during parsing. The import review screen prompts the user to verify it.
- **Dynamic imports**: Heavy dialog components in `recipe-library.tsx` are loaded via `next/dynamic` to avoid chunk-loading crashes after Vercel deployments.
