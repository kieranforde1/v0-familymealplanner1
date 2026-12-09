"use client"

// Spending trends and money-saving ideas from Ocado orders.

import { useEffect, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Loader2, Sparkles } from "lucide-react"
import { formatPence } from "@/lib/ocado/select-product"
import type { Insights } from "@/lib/orders/insights"

const fmtWeek = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short" })
const pounds = (p: number) => `£${Math.round(p / 100).toLocaleString("en-GB")}`

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-2xl font-semibold mt-1 tabular-nums">{value}</p>
      {note && <p className="text-xs text-muted-foreground mt-0.5">{note}</p>}
    </div>
  )
}

function WeeklyChart({ weeks, average }: { weeks: Insights["weeks"]; average: number | null }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(1, ...weeks.map((w) => w.pence), average ?? 0)
  const h = 160
  return (
    <div>
      <div className="relative" style={{ height: h }} onMouseLeave={() => setHover(null)}>
        {/* Recessive grid: average line */}
        {average !== null && (
          <div
            className="absolute left-0 right-0 border-t border-dashed border-muted-foreground/40"
            style={{ bottom: (average / max) * h }}
          >
            <span className="absolute right-0 -top-4 text-[10px] text-muted-foreground">avg {pounds(average)}</span>
          </div>
        )}
        <div className="absolute inset-0 flex items-end gap-[2px]">
          {weeks.map((w, i) => (
            <div
              key={w.weekStart}
              className="flex-1 h-full flex items-end cursor-default"
              onMouseEnter={() => setHover(i)}
              onTouchStart={() => setHover(i)}
              role="img"
              aria-label={`Week of ${fmtWeek(w.weekStart)}: ${formatPence(w.pence)}`}
            >
              <div
                className={`w-full rounded-t-[4px] ${hover === i ? "bg-primary" : "bg-primary/70"}`}
                style={{ height: w.pence ? Math.max(2, (w.pence / max) * h) : 0 }}
              />
            </div>
          ))}
        </div>
        {hover !== null && (
          <div
            className="absolute -top-2 -translate-y-full rounded-md border bg-popover px-2 py-1 text-xs shadow-sm whitespace-nowrap pointer-events-none"
            style={{ left: `${(hover / weeks.length) * 100}%`, transform: `translate(${hover > weeks.length / 2 ? "-100%" : "0"}, -100%)` }}
          >
            Week of {fmtWeek(weeks[hover].weekStart)}: <span className="font-medium">{formatPence(weeks[hover].pence)}</span>
          </div>
        )}
      </div>
      <div className="flex justify-between text-[10px] text-muted-foreground mt-1">
        <span>{fmtWeek(weeks[0].weekStart)}</span>
        <span>This week</span>
      </div>
    </div>
  )
}

export function SpendingInsights() {
  const [data, setData] = useState<Insights | null>(null)
  const [loading, setLoading] = useState(true)
  const [summary, setSummary] = useState<string | null>(null)
  const [summarising, setSummarising] = useState(false)

  useEffect(() => {
    fetch("/api/ocado/insights")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d?.data ?? null))
      .finally(() => setLoading(false))
  }, [])

  const summarise = async () => {
    setSummarising(true)
    try {
      const res = await fetch("/api/ocado/insights/summary", { method: "POST" })
      const d = await res.json()
      setSummary(res.ok ? d.summary : "Couldn't write a summary just now.")
    } finally {
      setSummarising(false)
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="animate-spin text-muted-foreground" />
      </div>
    )
  }
  if (!data || data.weeks.every((w) => w.pence === 0)) {
    return (
      <Card className="max-w-3xl mx-auto">
        <CardContent className="py-6 text-sm text-muted-foreground">
          No delivered Ocado orders yet. Once your order emails are coming in (see the Stock tab), your spending shows here.
        </CardContent>
      </Card>
    )
  }

  const topCategory = data.categories[0]
  return (
    <div className="flex flex-col gap-6 max-w-3xl mx-auto">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-serif font-semibold">Spending</h2>
          <p className="text-sm text-muted-foreground mt-1">From Ocado orders (after anything returned at the door) and shop receipts.</p>
        </div>
        <Button variant="outline" size="sm" onClick={summarise} disabled={summarising}>
          {summarising ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          <span className="ml-2">Summarise</span>
        </Button>
      </div>

      {summary && (
        <Card>
          <CardContent className="py-4">
            <ul className="list-disc pl-5 space-y-1.5 text-sm">
              {summary
                .split("\n")
                .filter((l) => l.trim().startsWith("-"))
                .map((l, i) => (
                  <li key={i}>{l.replace(/^\s*-\s*/, "").replace(/\*\*/g, "")}</li>
                ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Stat label="Average week" value={data.averageWeekPence !== null ? pounds(data.averageWeekPence) : "–"} />
        <Stat
          label={`Last ${data.trendWeeks ?? 4} weeks`}
          value={data.trend !== null ? `${data.trend > 0 ? "+" : ""}${Math.round(data.trend * 100)}%` : "–"}
          note={`against the ${data.trendWeeks ?? 4} before`}
        />
        <Stat label="Returned at the door" value={pounds(data.returns.pence)} note={`${data.returns.count} items, 12 weeks`} />
        <Stat label="Binned" value={pounds(data.waste.pence)} note={`${data.waste.count} items, 12 weeks`} />
      </div>

      {data.plan && (
        <Card>
          <CardContent className="py-4 flex flex-col gap-2 text-sm">
            <p>
              <span className="text-2xl font-semibold mr-2">{Math.round(data.plan.share * 100)}%</span>
              of food spend went on the meal plan
              <span className="text-muted-foreground">
                {" "}
                ({pounds(data.plan.planPence)} of {pounds(data.plan.foodPence)}, last {data.plan.orders} order
                {data.plan.orders === 1 ? "" : "s"} with a plan)
              </span>
            </p>
            <div className="flex h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
              <div className="bg-primary" style={{ width: `${Math.round(data.plan.share * 100)}%` }} />
            </div>
            {data.plan.otherCategories.length > 0 && (
              <p className="text-xs text-muted-foreground">
                The rest:{" "}
                {data.plan.otherCategories.map((c) => `${c.category} ${pounds(c.pence)}`).join(" · ")}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Spend per week</CardTitle>
        </CardHeader>
        <CardContent className="pt-6">
          <WeeklyChart weeks={data.weeks} average={data.averageWeekPence} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Where it goes</CardTitle>
          {topCategory && (
            <p className="text-xs text-muted-foreground">
              Last 12 weeks. {topCategory.category[0].toUpperCase() + topCategory.category.slice(1)} is the biggest share.
            </p>
          )}
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {data.categories.map((c) => (
            <div key={c.category} className="grid grid-cols-[8rem_1fr_4.5rem] items-center gap-2 text-sm">
              <span className="truncate">{c.category}</span>
              <div className="h-3">
                <div
                  className="h-3 rounded-r-[4px] bg-primary/70"
                  style={{ width: `${(c.pence / data.categories[0].pence) * 100}%` }}
                  title={`${c.category}: ${formatPence(c.pence)}`}
                />
              </div>
              <span className="text-right tabular-nums">
                {pounds(c.pence)} <span className="text-muted-foreground text-xs">{Math.round(c.share * 100)}%</span>
              </span>
            </div>
          ))}
        </CardContent>
      </Card>

      {data.swaps.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Cheaper swaps you&apos;ve already tried</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            {data.swaps.map((s) => (
              <div key={s.from} className="flex justify-between gap-3">
                <span>
                  {s.from} → <span className="font-medium">{s.to}</span>
                </span>
                <span className="text-right whitespace-nowrap">save ~{pounds(s.savingPerYearPence)}/yr</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid sm:grid-cols-2 gap-6 [&>*]:min-w-0">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Most spent on</CardTitle>
            <p className="text-xs text-muted-foreground">Last 12 weeks</p>
          </CardHeader>
          <CardContent className="flex flex-col gap-1.5 text-sm">
            {data.topProducts.map((p) => (
              <div key={p.name} className="flex justify-between gap-3">
                <span className="truncate min-w-0">{p.name}</span>
                <span className="tabular-nums whitespace-nowrap">{formatPence(p.pence)}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Price changes</CardTitle>
            <p className="text-xs text-muted-foreground">Things you buy often, first time against latest</p>
          </CardHeader>
          <CardContent className="flex flex-col gap-1.5 text-sm">
            {data.priceChanges.length === 0 && <p className="text-muted-foreground">Nothing has moved much.</p>}
            {data.priceChanges.map((p) => (
              <div key={p.name} className="flex justify-between gap-3">
                <span className="truncate min-w-0">{p.name}</span>
                <span className="tabular-nums whitespace-nowrap">
                  {formatPence(p.fromPence)} → {formatPence(p.toPence)} ({p.change > 0 ? "+" : ""}
                  {Math.round(p.change * 100)}%)
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {data.returns.often.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Often unavailable or sent back</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-1.5 text-sm">
            {data.returns.often.map((r) => (
              <div key={r.name} className="flex justify-between gap-3">
                <span className="truncate">{r.name}</span>
                <span className="whitespace-nowrap">{r.times} times</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
