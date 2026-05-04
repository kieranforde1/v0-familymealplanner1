"use client"

export default function Error({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <div className="flex min-h-screen items-center justify-center flex-col gap-4 p-4">
      <p className="text-muted-foreground text-sm">Something went wrong loading this page.</p>
      <button
        onClick={reset}
        className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm font-medium"
      >
        Try again
      </button>
    </div>
  )
}
