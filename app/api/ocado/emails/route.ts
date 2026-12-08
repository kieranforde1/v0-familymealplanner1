import { NextResponse } from "next/server"
import { z } from "zod"
import { applyEmail } from "@/lib/orders/db"

export const maxDuration = 60

const schema = z.object({
  emails: z
    .array(
      z.object({
        messageId: z.string().min(1).max(200),
        subject: z.string().max(500),
        sentAt: z.string().datetime({ offset: true }),
        body: z.string().max(2_000_000),
      }),
    )
    .max(25),
  // Re-read emails already applied (after a parser fix)
  force: z.boolean().optional(),
})

// Ocado order emails, sent by the Gmail Apps Script (integrations/gmail-ocado). Bodies aren't stored.
export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  // Oldest first, so later changes win
  const emails = [...parsed.data.emails].sort((a, b) => a.sentAt.localeCompare(b.sentAt))
  const results = []
  for (const email of emails) results.push(await applyEmail(email, parsed.data.force))
  return NextResponse.json({ results })
}
