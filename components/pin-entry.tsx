"use client"

import type React from "react"
import { useState, useEffect } from "react"
import { Input } from "@/components/ui/input"

interface PinEntryProps {
  onVerify: (pin: string) => boolean
}

export function PinEntry({ onVerify }: PinEntryProps) {
  const [pin, setPin] = useState("")
  const [error, setError] = useState("")

  useEffect(() => {
    if (pin.length === 4) {
      const isValid = onVerify(pin)
      if (!isValid) {
        setError("Incorrect PIN. Please try again.")
        setPin("")
      }
      // If valid, onVerify will trigger the unlock - no need to do anything else
    }
  }, [pin, onVerify])

  const handlePinChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.replace(/\D/g, "").slice(0, 4) // Only digits, max 4
    setPin(value)
    setError("")
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-primary/10 to-accent/10 p-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="text-6xl mb-6">🔒</div>
          <h1 className="text-3xl font-bold text-foreground mb-2">Family Meal Planner</h1>
          <p className="text-muted-foreground">Enter your 4-digit PIN to unlock</p>
          <p className="text-xs text-muted-foreground mt-1">Default PIN: 1234</p>
        </div>

        <div className="space-y-6">
          <div className="space-y-3">
            <Input
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder="Enter PIN"
              value={pin}
              onChange={handlePinChange}
              className="text-center text-4xl tracking-[0.3em] font-bold h-20 bg-white border-2 border-border focus:border-primary rounded-xl"
              autoFocus
              maxLength={4}
            />

            {/* PIN dots indicator */}
            <div className="flex justify-center gap-3">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className={`w-4 h-4 rounded-full border-2 transition-all ${
                    pin.length > i ? "bg-primary border-primary" : "bg-transparent border-muted-foreground/30"
                  }`}
                />
              ))}
            </div>

            {error && <p className="text-sm text-destructive text-center font-medium">{error}</p>}
          </div>

          <button
            type="button"
            onClick={() => {
              if (pin.length >= 4) {
                const isValid = onVerify(pin)
                if (!isValid) {
                  setError("Incorrect PIN. Please try again.")
                  setPin("")
                }
              } else {
                setError("Please enter 4 digits")
              }
            }}
            className="w-full py-5 text-xl font-bold bg-primary text-primary-foreground border-4 border-primary/70 rounded-xl shadow-lg hover:bg-primary/90 hover:shadow-xl active:shadow-md transition-all"
          >
            Unlock App
          </button>

          <p className="text-center text-sm text-muted-foreground">PIN auto-submits when 4 digits entered</p>
        </div>
      </div>
    </div>
  )
}
