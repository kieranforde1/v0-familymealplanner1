"use client"

import type React from "react"

import { useState, useRef } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { useToast } from "@/hooks/use-toast"
import { downloadAppData } from "@/lib/utils/storage-utils"
import { importAppData } from "@/lib/actions/import-data"
import { Download, Settings, Upload } from "@/components/ui/icons"
import { mutate } from "swr"

export function DataManagement() {
  const [isOpen, setIsOpen] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const { toast } = useToast()

  const handleExport = async () => {
    try {
      setIsExporting(true)
      await downloadAppData()
      toast({
        title: "Data exported successfully",
        description: "Your meal planner data has been downloaded as a JSON file.",
      })
    } catch (error) {
      console.error("[v0] Export error:", error)
      toast({
        title: "Export failed",
        description: "There was an error exporting your data from the database.",
        variant: "destructive",
      })
    } finally {
      setIsExporting(false)
    }
  }

  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    try {
      setIsImporting(true)
      const text = await file.text()
      const result = await importAppData(text)

      if (result.success) {
        // Revalidate all data
        mutate(() => true, undefined, { revalidate: true })

        toast({
          title: "Data imported successfully",
          description: `Imported ${result.stats?.recipes || 0} recipes, ${result.stats?.pantryItems || 0} pantry items, and ${result.stats?.shoppingLists || 0} shopping lists.`,
        })
        setIsOpen(false)
      } else {
        toast({
          title: "Import failed",
          description: result.error || "There was an error importing your data.",
          variant: "destructive",
        })
      }
    } catch (error) {
      console.error("[v0] Import error:", error)
      toast({
        title: "Import failed",
        description: "There was an error reading the file.",
        variant: "destructive",
      })
    } finally {
      setIsImporting(false)
      if (fileInputRef.current) {
        fileInputRef.current.value = ""
      }
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Settings size={16} className="mr-2" />
          Data
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Data Management</DialogTitle>
          <DialogDescription>
            Import or export your data. All data is automatically synced across devices.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label className="text-sm font-medium">Import Data</Label>
            <p className="text-sm text-muted-foreground mb-2">
              Upload a JSON backup file to import recipes, meal plans, and pantry items.
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={handleImport}
              className="hidden"
              id="import-file"
            />
            <Button
              onClick={() => fileInputRef.current?.click()}
              className="w-full"
              disabled={isImporting}
              variant="outline"
            >
              <Upload size={16} className="mr-2" />
              {isImporting ? "Importing..." : "Upload Backup"}
            </Button>
          </div>

          <div>
            <Label className="text-sm font-medium">Export Data</Label>
            <p className="text-sm text-muted-foreground mb-2">
              Download all your recipes, meal plans, and pantry items as a JSON file for backup purposes.
            </p>
            <Button onClick={handleExport} className="w-full" disabled={isExporting}>
              <Download size={16} className="mr-2" />
              {isExporting ? "Exporting..." : "Download Backup"}
            </Button>
          </div>

          <div className="rounded-lg bg-muted p-4">
            <p className="text-sm text-muted-foreground">
              <strong>Note:</strong> Your data is now stored in the cloud and automatically syncs across all devices.
              Import/export is available for backup and migration purposes.
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
