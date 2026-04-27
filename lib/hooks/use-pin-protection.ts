"use client"

import { useState, useEffect } from "react"

const PIN_KEY = "meal-planner-pin"
const PIN_VERIFIED_KEY = "meal-planner-pin-verified"
const DEFAULT_PIN = "1234" // Default PIN for first-time setup

export function usePinProtection() {
  const [isVerified, setIsVerified] = useState(false)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    // Check if PIN is already verified in this session
    const verified = sessionStorage.getItem(PIN_VERIFIED_KEY)
    if (verified === "true") {
      setIsVerified(true)
    }
    setIsLoading(false)
  }, [])

  const verifyPin = (inputPin: string): boolean => {
    const storedPin = localStorage.getItem(PIN_KEY) || DEFAULT_PIN

    if (inputPin === storedPin) {
      setIsVerified(true)
      sessionStorage.setItem(PIN_VERIFIED_KEY, "true")
      return true
    }
    return false
  }

  const changePin = (oldPin: string, newPin: string): boolean => {
    const storedPin = localStorage.getItem(PIN_KEY) || DEFAULT_PIN

    if (oldPin === storedPin) {
      localStorage.setItem(PIN_KEY, newPin)
      return true
    }
    return false
  }

  const logout = () => {
    setIsVerified(false)
    sessionStorage.removeItem(PIN_VERIFIED_KEY)
  }

  return {
    isVerified,
    isLoading,
    verifyPin,
    changePin,
    logout,
  }
}
