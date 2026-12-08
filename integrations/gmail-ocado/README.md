# Ocado emails → Family Meal Planner

A small Google Apps Script that runs in your own Google account. Every hour it finds Ocado order
emails and sends them to the app, which turns them into orders, stock and spending history.
Only emails from `noreply@email.ocado.com` with order subjects are read. The app keeps the
products, prices and dates; it doesn't store the email, your address or card details.

## What the app reads

| Email | Used for |
|---|---|
| Confirmation of your order / …order changes | What's ordered. Only the latest one before cut-off counts; a moved slot is followed by order reference. |
| Your upcoming Ocado delivery | What was actually picked, prices after offers, substitutions. Replaces the confirmation. |
| Your receipt and updates for today's delivery | Items returned or unavailable at the door, final total. |

## Setup (about 5 minutes)

1. In Vercel, make sure `OCADO_EXTENSION_TOKEN` is set (any long random string) and redeploy.
2. Go to https://script.google.com, signed in as the Gmail account that gets the Ocado emails,
   and create a **New project**. Name it "Ocado to meal planner".
3. Replace the contents of `Code.gs` with this folder's `Code.gs` and save.
4. **Project Settings** (cog) → **Script properties** → add:
   - `APP_URL`: your app's address, e.g. `https://your-app.vercel.app`
   - `APP_TOKEN`: the same value as `OCADO_EXTENSION_TOKEN`
5. Back in the editor, pick `backfill` in the function menu and **Run**. Google asks you to allow the
   script to read your email and connect to an external service: this is your own script, so
   choose your account → Advanced → Go to project → Allow.
6. Run `refreshAll` (Claude works out what each product is; may take a few minutes. Run it again if
   the log says there are products still to do).
7. Run `install` to check for new emails every hour.

The **Execution log** shows how many emails were read. If one couldn't be read the log says why;
the app also lists unread emails under Stock → Orders.
