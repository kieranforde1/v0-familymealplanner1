# Family Meal Planner

A meal planner for one household. Keep your recipes in one place, pick the week's meals and get a shopping list.

<!-- Add screenshots at these paths, then uncomment:
![The weekly plan](docs/screenshot-1.png)
![The recipe library](docs/screenshot-2.png)
-->

## What it does

- **Weekly plan.** Choose meals from your library, schedule slots or freezer portions, get defrost reminders and "use it up" suggestions, and turn the plan into a shopping list.
- **Shopping list & Ocado basket.** Aggregates metric ingredient amounts into shop sections, picks best-value Ocado products, checks pasted notes or baskets for cheaper swaps, and fills your Ocado cart via the Chrome extension (`extensions/ocado-basket/`).
- **Stock, freezer & receipts.** Builds house stock and estimated use-by dates from Ocado emails (`integrations/gmail-ocado/`) or photographed shop receipts, tracks home-frozen meals, and deducts stock when meals are marked cooked.
- **Spending insights.** Tracks weekly spend, 8-week trends, meal-plan spend share, price changes, doorstep returns and food waste.
- **Recipe library.** Search, rate, view estimated cost per portion, and filter by cooking time, protein, diet, popularity or what's in your pantry.
- **Add recipes your way.** Import from a web page or photos, paste text or JSON, or type one in. Claude reads pages and photos, and you review the result before saving.
- **Cooking view.** Scales ingredients to the number of portions and converts them to metric.
- **Edit with AI.** Ask Claude for suggestions, a specific change or a calorie estimate.
- **Version history.** Go back to an earlier version of a recipe.
- **Works like an app.** Add it to your phone's home screen.

## Built with

Next.js 16, React 19, Tailwind CSS, shadcn/ui, Supabase, the Claude API and Vercel. Started in v0.

## Make your own copy

Click **Use this template** on GitHub, or fork the repo. Then follow the steps below.

### 1. Set up Supabase

Create a project at [supabase.com](https://supabase.com). Open the SQL editor and run these files from `scripts/`, in this order:

1. `001_create_tables.sql`
2. `002_create_shopping_lists.sql`
3. `004_add_rating_and_times_planned.sql`
4. `005_add_recipe_versions.sql`
5. `006_add_recipe_servings.sql`
6. `007_add_recipe_calories.sql`
7. `008_grant_access.sql`
8. `009_ocado_basket.sql`
9. `010_portions_pantry_qty_cart.sql`
10. `011_basket_bought.sql`
11. `012_orders_stock_meals.sql`
12. `013_freezer_past_orders.sql`
13. `014_receipt_lines.sql`
14. `015_shop_receipts.sql`

Skip `002_seed_sample_data.sql`, `003_disable_email_confirmation.sql` and `supabase/migrations/`. They're from an older version that had user accounts.

### 2. Fill in the environment variables

Copy the example file, then fill it in:

```bash
cp .env.example .env.local
```

| Variable | What it's for |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Your Supabase project. Both are public by design. |
| `SUPABASE_SERVICE_ROLE_KEY` | Full access to your database. Keep it secret. |
| `ANTHROPIC_API_KEY` | The AI recipe, receipt and product-profiling features. |
| `APP_PASSPHRASE` | What you type to log in. At least 4 characters, but longer is safer. |
| `SESSION_SECRET` | Signs the login cookie. At least 32 characters. |
| `CRON_SECRET` | Lets the keep-alive job in. Use a long random value. |
| `OCADO_EXTENSION_TOKEN` | Optional (at least 32 characters). Lets the Ocado Chrome extension (`extensions/ocado-basket/`) and Gmail sync script (`integrations/gmail-ocado/`) call `/api/ocado/*`. |

To make a long random value:

```bash
openssl rand -hex 32
```

### 3. Run it

```bash
pnpm install
pnpm dev
```

Open <http://localhost:3000>.

### 4. Put it online

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fkieranforde1%2Fv0-familymealplanner1&env=NEXT_PUBLIC_SUPABASE_URL,NEXT_PUBLIC_SUPABASE_ANON_KEY,SUPABASE_SERVICE_ROLE_KEY,ANTHROPIC_API_KEY,APP_PASSPHRASE,SESSION_SECRET,CRON_SECRET)

Supabase pauses free projects after 7 days without activity, so Vercel pings the database every two days. A GitHub Actions workflow does the same daily as a backup. To use it, add two repository secrets: `APP_URL` (your site's address) and `CRON_SECRET` (the same value as in Vercel). If you don't want it, delete `.github/workflows/keep-supabase-alive.yml`.

## How the login works

There's one passphrase for the whole household. `proxy.ts` checks every page and API route for a signed cookie, which lasts a year. If the passphrase or secret is missing, nobody gets in. To log everyone out, change `APP_PASSPHRASE`.

To save your household typing it, send them a private link: your site's address, then `/login#` and the passphrase. Opening it once on each device logs them in. Anyone with the link can get in, so treat it like the passphrase. A passphrase made of letters, numbers and hyphens works best in a link.

After 10 wrong tries an address has to wait 15 minutes. That count is kept in each server's memory, so it slows guessing but doesn't stop it. Use a long passphrase.

To check the login after a change:

1. Open the site in a private window. You should see the login page.
2. Open `/api/recipes`. You should see `{"error":"Not logged in"}`.
3. Log in with a wrong passphrase. You should see an error.
4. Log in with the right one. You should see your recipes.
5. Open your private link in a new private window. You should go straight to your recipes.
6. In a private window, open `/api/cron/keep-alive`. You should see `{"error":"Unauthorized"}`.
