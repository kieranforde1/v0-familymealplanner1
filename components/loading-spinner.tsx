import { Loader2 } from "@/components/ui/icons"

export function LoadingSpinner() {
  return (
    <div className="flex items-center justify-center py-12">
      <Loader2 size={32} className="animate-spin text-muted-foreground" />
    </div>
  )
}
