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

### Supabase schema grant requirement (from October 30, 2026)
Any new table created in the `public` schema must include explicit grants or it won't be accessible via the Data API (PostgREST/supabase-js). Always add to new table migration scripts:

```sql
ALTER TABLE your_table_name ENABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE your_table_name TO service_role;
```

Existing tables created before May 30, 2026 are unaffected.

## Keeping Supabase awake
Supabase's free tier auto-pauses a project after 7 days with no database activity. `vercel.json` defines a Cron Job that hits `GET /api/cron/keep-alive` (`app/api/cron/keep-alive/route.ts`) every two days, and `.github/workflows/keep-supabase-alive.yml` calls it daily using the `APP_URL` and `CRON_SECRET` repository secrets. Both send `Authorization: Bearer <CRON_SECRET>`. The route runs a trivial read query against the `recipes` table — enough to count as activity and prevent the pause. If this ever needs to move to a different schedule or endpoint, keep the interval comfortably under 7 days.

## Key Conventions
- **Units**: Ingredient amounts are converted to metric (g/ml) at parse time in `lib/utils/recipe-parser.ts`. The cooking view also does display-time conversion via `lib/utils/unit-conversion.ts` for any older recipes stored in imperial.
- **Servings**: Stored per recipe in the `recipes.servings` column. The cooking view scales ingredient amounts relative to this base. Always pass `servings` when creating or updating recipes via the API.
- **Cooking time**: Only extracted from metadata lines (not step text) during parsing. The import review screen prompts the user to verify it.
- **Dynamic imports**: Heavy dialog components in `recipe-library.tsx` are loaded via `next/dynamic` to avoid chunk-loading crashes after Vercel deployments.
