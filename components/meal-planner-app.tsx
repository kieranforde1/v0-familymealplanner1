"use client"

import { useState, useEffect } from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { RecipeLibrary } from "@/components/recipe-library"
import { WeeklyPlanning } from "@/components/weekly-planning"
import { ShoppingList } from "@/components/shopping-list"
import { DataManagement } from "@/components/data-management"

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
      if (["planning", "recipes", "shopping"].includes(hash)) {
        setActiveTab(hash)
      }
    }

    // Set initial tab from hash
    handleHashChange()

    window.addEventListener("hashchange", handleHashChange)
    return () => window.removeEventListener("hashchange", handleHashChange)
  }, [])

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <h1 className="text-2xl font-bold text-primary">Family Meal Planner</h1>
          <DataManagement />
        </div>
      </header>

      <main className="container mx-auto px-4 py-6">
        <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="planning">
              <span className="hidden sm:inline">Weekly Planning</span>
              <span className="sm:hidden">Plan</span>
            </TabsTrigger>
            <TabsTrigger value="shopping">
              <span className="hidden sm:inline">Shopping List</span>
              <span className="sm:hidden">List</span>
            </TabsTrigger>
            <TabsTrigger value="recipes">
              <span className="hidden sm:inline">Recipe Library</span>
              <span className="sm:hidden">Library</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="planning" className="mt-6">
            <WeeklyPlanning />
          </TabsContent>

          <TabsContent value="shopping" className="mt-6">
            <ShoppingList />
          </TabsContent>

          <TabsContent value="recipes" className="mt-6">
            <RecipeLibrary />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  )
}
