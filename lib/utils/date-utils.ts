export function getWeekStart(date: Date = new Date()): string {
  const d = new Date(date)
  const day = d.getDay()
  const diff = d.getDate() - day + (day === 0 ? -6 : 1) // adjust when day is sunday
  const monday = new Date(d.setDate(diff))
  return monday.toISOString().split("T")[0]
}

export function formatWeekRange(weekStart: string): string {
  const start = new Date(weekStart)
  const end = new Date(start)
  end.setDate(start.getDate() + 6)

  const formatDate = (date: Date) => {
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    })
  }

  return `${formatDate(start)} - ${formatDate(end)}`
}

export function addWeeks(weekStart: string, weeks: number): string {
  const date = new Date(weekStart)
  date.setDate(date.getDate() + weeks * 7)
  return getWeekStart(date)
}
