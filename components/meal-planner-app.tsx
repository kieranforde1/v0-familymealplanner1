"use client"

import { useState, useEffect } from "react"
import { RecipeLibrary } from "@/components/recipe-library"
import { WeeklyPlanning } from "@/components/weekly-planning"
import { ShoppingList } from "@/components/shopping-list"
import dynamic from "next/dynamic"

const StockView = dynamic(() => import("@/components/stock-view").then((m) => m.StockView), { ssr: false })
const SpendingInsights = dynamic(() => import("@/components/spending-insights").then((m) => m.SpendingInsights), {
  ssr: false,
})

const TABS = [
  {
    value: "planning",
    label: "Plan",
    fullLabel: "Weekly Plan",
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
      </svg>
    ),
  },
  {
    value: "shopping",
    label: "List",
    fullLabel: "Shopping List",
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
        <line x1="3" y1="6" x2="21" y2="6" />
        <path d="M16 10a4 4 0 0 1-8 0" />
      </svg>
    ),
  },
  {
    value: "stock",
    label: "Stock",
    fullLabel: "Stock",
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="4" y="2" width="16" height="20" rx="2" />
        <line x1="4" y1="10" x2="20" y2="10" />
        <line x1="8" y1="5" x2="8" y2="7" />
        <line x1="8" y1="13" x2="8" y2="16" />
      </svg>
    ),
  },
  {
    value: "insights",
    label: "Spend",
    fullLabel: "Spending",
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <line x1="6" y1="20" x2="6" y2="12" />
        <line x1="12" y1="20" x2="12" y2="4" />
        <line x1="18" y1="20" x2="18" y2="9" />
      </svg>
    ),
  },
  {
    value: "recipes",
    label: "Recipes",
    fullLabel: "Recipe Library",
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
        <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
      </svg>
    ),
  },
]

export function MealPlannerApp() {
  const [activeTab, setActiveTab] = useState("planning")

  const handleTabChange = (value: string) => {
    setActiveTab(value)
    if (typeof window !== "undefined") {
      window.location.hash = value
    }
  }

  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.slice(1)
      if (TABS.some((t) => t.value === hash)) {
        setActiveTab(hash)
      }
    }
    handleHashChange()
    window.addEventListener("hashchange", handleHashChange)
    return () => window.removeEventListener("hashchange", handleHashChange)
  }, [])

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* App header */}
      <header className="border-b bg-card sticky top-0 z-40 shadow-sm">
        <div className="container mx-auto px-4 sm:px-6 py-4 sm:py-5 flex items-center justify-between">
          <h1 className="text-2xl sm:text-3xl font-serif font-bold text-primary tracking-tight">🍽 Family Meal Planner</h1>
          {/* Desktop tab bar */}
          <nav className="hidden sm:flex gap-1">
            {TABS.map((tab) => (
              <button
                key={tab.value}
                onClick={() => handleTabChange(tab.value)}
                className={`px-3 py-1.5 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === tab.value
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.fullLabel}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {/* Main content — add bottom padding on mobile for nav bar */}
      <main className="flex-1 container mx-auto px-4 sm:px-6 py-8 sm:py-10 pb-24 sm:pb-10">
        {activeTab === "planning" && <WeeklyPlanning />}
        {activeTab === "shopping" && <ShoppingList />}
        {activeTab === "recipes" && <RecipeLibrary />}
        {activeTab === "stock" && <StockView />}
        {activeTab === "insights" && <SpendingInsights />}
      </main>

      {/* Mobile bottom navigation */}
      <nav className="sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-card border-t shadow-sm">
        <div className="flex">
          {TABS.map((tab) => {
            const active = activeTab === tab.value
            return (
              <button
                key={tab.value}
                onClick={() => handleTabChange(tab.value)}
                className={`flex-1 flex flex-col items-center gap-0.5 py-2.5 transition-colors ${
                  active ? "text-primary" : "text-muted-foreground"
                }`}
              >
                <span className={`transition-transform ${active ? "scale-110" : ""}`}>
                  {tab.icon}
                </span>
                <span className={`text-[10px] font-medium ${active ? "text-primary" : "text-muted-foreground"}`}>
                  {tab.label}
                </span>
                {active && (
                  <span className="absolute bottom-0 w-8 h-0.5 bg-primary rounded-t-full" />
                )}
              </button>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
