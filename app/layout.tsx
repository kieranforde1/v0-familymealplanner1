import type React from "react"
import type { Metadata, Viewport } from "next"
import { Inter, Playfair_Display } from "next/font/google"
import { Toaster } from "@/components/toaster"
import { Suspense } from "react"
import "./globals.css"

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
})

const playfairDisplay = Playfair_Display({
  subsets: ["latin"],
  weight: ["400", "600", "700", "800"],
  style: ["normal", "italic"],
  variable: "--font-playfair",
})

export const metadata: Metadata = {
  title: "Family Meal Planner",
  description: "Plan your family meals and generate shopping lists",
  generator: "v0.app",
  applicationName: "Meal Planner",
  appleWebApp: {
    capable: true,
    title: "Meal Planner",
    statusBarStyle: "black-translucent",
  },
  other: {
    // Next only emits the unprefixed "mobile-web-app-capable" tag; iOS Safari
    // (pre-17.4) needs the apple- prefixed version to enable standalone mode.
    "apple-mobile-web-app-capable": "yes",
  },
}

export const viewport: Viewport = {
  themeColor: "#F97316",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body className={`font-sans ${inter.variable} ${playfairDisplay.variable} antialiased`}>
        <Suspense fallback={null}>
          {children}
          <Toaster />
        </Suspense>
      </body>
    </html>
  )
}
