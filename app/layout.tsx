import type React from "react"
import type { Metadata } from "next"
import { Inter } from "next/font/google"
import { Toaster } from "@/components/toaster"
import { Suspense } from "react"
import "./globals.css"
import { PinProtectionWrapper } from "@/components/pin-protection-wrapper"

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
})

export const metadata: Metadata = {
  title: "Family Meal Planner",
  description: "Plan your family meals and generate shopping lists",
  generator: "v0.app",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body className={`font-sans ${inter.variable} antialiased`}>
        <Suspense fallback={null}>
          <PinProtectionWrapper>{children}</PinProtectionWrapper>
          <Toaster />
        </Suspense>
      </body>
    </html>
  )
}
