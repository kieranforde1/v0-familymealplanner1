import { isGateConfigured } from "@/lib/session"
import { FamilyLink } from "./family-link"

const ERRORS: Record<string, string> = {
  wrong: "That passphrase isn't right. Try again.",
  wait: "Too many wrong tries. Wait 15 minutes, then try again.",
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>
}) {
  const { error } = await searchParams
  const message = isGateConfigured()
    ? typeof error === "string"
      ? ERRORS[error]
      : undefined
    : "This app isn't set up yet. Add APP_PASSPHRASE (at least 12 characters) and SESSION_SECRET (at least 32) to its environment variables."

  return (
    <div className="flex min-h-svh items-center justify-center p-6">
      <form id="login-form" action="/api/login" method="post" className="flex w-full max-w-sm flex-col gap-4">
        <h1 className="text-2xl font-semibold">Family Meal Planner</h1>
        <label className="flex flex-col gap-2 text-sm font-medium">
          Passphrase
          <input
            type="password"
            name="passphrase"
            required
            autoFocus
            autoComplete="current-password"
            aria-describedby={message ? "login-error" : undefined}
            className="rounded-lg border px-3 py-2 text-base font-normal"
          />
        </label>
        {message && (
          <p id="login-error" role="alert" className="text-sm text-red-700 dark:text-red-400">
            {message}
          </p>
        )}
        <button type="submit" className="rounded-lg bg-foreground px-4 py-2 font-medium text-background">
          Log in
        </button>
      </form>
      <FamilyLink formId="login-form" />
    </div>
  )
}
