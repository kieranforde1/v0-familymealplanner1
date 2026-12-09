import { NextResponse } from "next/server"
import { getAnthropicClient } from "@/lib/anthropic/client"
import { loadInsights } from "@/lib/orders/load-insights"

export const maxDuration = 60

const SYSTEM = `You look at a UK family's grocery spending (mostly Ocado, plus shop receipts) and write a short, plain-English summary for them.

Write 4 to 6 bullet points in Markdown ("- " at the start of each). Cover what stands out: how spending is moving, where most of it goes, and the most useful concrete ways to spend less, with £ amounts from the data. Name specific products. Don't repeat every number, don't moralise about treats, and don't suggest anything the data doesn't support. Amounts in the data are in pence; write them in pounds.`

// A short written summary of the spending page, from Claude
export async function POST() {
  try {
    const insights = await loadInsights()
    const { weeks, ...rest } = insights
    const response = await getAnthropicClient().messages.create({
      model: "claude-opus-5-5",
      max_tokens: 1500,
      output_config: { effort: "low" },
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: JSON.stringify({ spendPerWeek: weeks.filter((w) => w.pence > 0), ...rest, regulars: rest.regulars.slice(0, 25) }),
        },
      ],
    })
    const text = response.content.find((b) => b.type === "text")
    if (!text || text.type !== "text") throw new Error("No summary")
    return NextResponse.json({ summary: text.text })
  } catch (error) {
    console.error("Failed to summarise spending:", error)
    return NextResponse.json({ error: "Failed to summarise spending" }, { status: 500 })
  }
}
