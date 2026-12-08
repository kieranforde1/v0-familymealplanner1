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
- `OCADO_EXTENSION_TOKEN` (optional: lets the Ocado browser extension call `/api/ocado/*`; see `extensions/ocado-basket/README.md`)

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
- Ocado has no public API. Products get in via the review screen, a pasted JSON list (e.g. from Claude in Chrome), or the Chrome extension in `extensions/ocado-basket/`, whose `ocado-adapter.js` still needs Ocado's search and add-to-basket requests filling in.
- Tests: `pnpm test` (vitest, `tests/`).

## Key Conventions
- **Units**: Ingredient amounts are converted to metric (g/ml) at parse time in `lib/utils/recipe-parser.ts`. The cooking view also does display-time conversion via `lib/utils/unit-conversion.ts` for any older recipes stored in imperial.
- **Servings**: Stored per recipe in the `recipes.servings` column. The cooking view scales ingredient amounts relative to this base. Always pass `servings` when creating or updating recipes via the API.
- **Cooking time**: Only extracted from metadata lines (not step text) during parsing. The import review screen prompts the user to verify it.
- **Dynamic imports**: Heavy dialog components in `recipe-library.tsx` are loaded via `next/dynamic` to avoid chunk-loading crashes after Vercel deployments.
