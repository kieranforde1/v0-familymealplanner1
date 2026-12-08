"use client"

import { useEffect } from "react"

// Lets a household share one link that logs in by itself: /login#the-passphrase
// Browsers never send the part after the # to a server, so the passphrase stays
// out of request logs. It's then posted like any typed passphrase.
export function FamilyLink({ formId }: { formId: string }) {
  useEffect(() => {
    function logIn() {
      const hash = window.location.hash.slice(1)
      if (!hash) return

      // Take the passphrase out of the address bar and the browser history.
      window.history.replaceState(null, "", window.location.pathname)

      let passphrase: string
      try {
        passphrase = decodeURIComponent(hash)
      } catch {
        passphrase = hash // it holds a % that isn't part of a code like %20
      }

      const form = document.getElementById(formId)
      if (!(form instanceof HTMLFormElement)) return
      const input = form.elements.namedItem("passphrase")
      if (!(input instanceof HTMLInputElement)) return
      input.value = passphrase
      form.requestSubmit()
    }

    logIn()
    // For when the link is opened in a tab that's already on the login page.
    window.addEventListener("hashchange", logIn)
    return () => window.removeEventListener("hashchange", logIn)
  }, [formId])

  return null
}
