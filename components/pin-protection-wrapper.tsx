"use client"

import type React from "react"
import { usePinProtection } from "@/lib/hooks/use-pin-protection"
import { PinEntry } from "@/components/pin-entry"

export function PinProtectionWrapper({ children }: { children: React.ReactNode }) {
  const { isVerified, isLoading, verifyPin } = usePinProtection()

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-coral-600" />
      </div>
    )
  }

  if (!isVerified) {
    return <PinEntry onVerify={verifyPin} />
  }

  return <>{children}</>
}
