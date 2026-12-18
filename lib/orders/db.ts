// Saves Ocado order emails as orders, and keeps stock in step with deliveries. Server only.

import { supabaseAdmin } from "@/lib/supabase/server"
import { selectAll, selectIn } from "@/lib/supabase/paged"
import { ingredientKey } from "@/lib/shopping/aggregate"
import { parseOcadoEmail, ukDate, type ParsedEmail } from "./parse-email"
import { profileProducts, PROFILES_PER_CALL } from "./profile-products"
import { extractWithClaude } from "./extract-with-claude"
import type { PastOrder } from "./past-orders"
import { receiptSum, type ShopReceipt } from "./shop-receipt"
import { stockStorage } from "./freezer"

export interface IncomingEmail {
  messageId: string
  subject: string
  sentAt: string
  body: string
}

export type ApplyResult = { messageId: string; kind: string; status: "applied" | "ignored" | "failed" | "duplicate"; note?: string }

// Stock is only built from deliveries this recent: older food will have gone
const STOCK_WINDOW_DAYS = 21
/** Orders and shop trips share a table; Ocado ones are matched by date and reference */
const OCADO = "Ocado"

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

async function record(email: IncomingEmail, parsed: ParsedEmail | null, status: "applied" | "ignored" | "failed", error?: string) {
  await supabaseAdmin.from("ocado_emails").upsert({
    message_id: email.messageId,
    kind: parsed?.kind ?? "other",
    sent_at: email.sentAt,
    delivery_date: parsed?.deliveryDate ?? null,
    status,
    error: error ?? null,
  })
}

async function findOrder(by: { confirmationRef?: string | null; orderNo?: string | null; deliveryDate?: string | null }) {
  if (by.confirmationRef) {
    const { data } = await supabaseAdmin.from("ocado_orders").select("*").eq("store", OCADO).eq("confirmation_ref", by.confirmationRef).maybeSingle()
    if (data) return data
  }
  if (by.orderNo) {
    const { data } = await supabaseAdmin.from("ocado_orders").select("*").eq("store", OCADO).eq("order_no", by.orderNo).maybeSingle()
    if (data) return data
  }
  if (by.deliveryDate) {
    const { data } = await supabaseAdmin.from("ocado_orders").select("*").eq("store", OCADO).eq("delivery_date", by.deliveryDate).maybeSingle()
    if (data) return data
  }
  return null
}

async function replaceLines(orderId: string, lines: ParsedEmail["lines"]) {
  if (lines.length === 0) {
    const { error } = await supabaseAdmin.from("ocado_order_lines").delete().eq("order_id", orderId)
    if (error) throw error
    return
  }
  // Insert replacement lines before deleting old ones so a failed insert never leaves an order empty
  const { data: existing, error: selError } = await supabaseAdmin
    .from("ocado_order_lines")
    .select("id")
    .eq("order_id", orderId)
  if (selError) throw selError
  const oldIds = (existing ?? []).map((r) => r.id)

  const { error: insError } = await supabaseAdmin.from("ocado_order_lines").insert(
    lines.map((l) => ({
      order_id: orderId,
      product_name: l.name,
      quantity: l.quantity,
      price_pence: l.pricePence,
      substitute: !!l.substitute,
    })),
  )
  if (insError) throw insError

  if (oldIds.length > 0) {
    const { error: delError } = await selectIn(oldIds, (chunk) =>
      supabaseAdmin.from("ocado_order_lines").delete().in("id", chunk).select("id"),
    ).then(
      () => ({ error: null }),
      (e) => ({ error: e }),
    )
    if (delError) throw delError
  }
}

/** Applies one email. Safe to call again with the same email. */
export async function applyEmail(email: IncomingEmail, force = false): Promise<ApplyResult> {
  const base = { messageId: email.messageId }
  if (!force) {
    const { data: seen } = await supabaseAdmin.from("ocado_emails").select("status").eq("message_id", email.messageId).maybeSingle()
    if (seen && seen.status !== "failed") return { ...base, kind: "", status: "duplicate" }
  }

  let parsed: ParsedEmail
  try {
    parsed = parseOcadoEmail(email.subject, email.body, email.sentAt)
  } catch (e) {
    await record(email, null, "failed", String(e))
    return { ...base, kind: "other", status: "failed", note: String(e) }
  }
  const kind = parsed.kind
  if (kind === "other") {
    await record(email, parsed, "ignored")
    return { ...base, kind, status: "ignored" }
  }
  if (parsed.problems.length) {
    try {
      const retry = await extractWithClaude(kind, email.body, email.sentAt)
      if (retry.problems.length === 0) parsed = retry
    } catch (e) {
      console.error("Claude couldn't read the email either:", e)
    }
  }
  if (parsed.problems.length) {
    await record(email, parsed, "failed", parsed.problems.join("; "))
    return { ...base, kind, status: "failed", note: parsed.problems.join("; ") }
  }

  try {
    const now = new Date().toISOString()
    let order = await findOrder(parsed)
    if (!order) {
      if (!parsed.deliveryDate) throw new Error("No order to attach this to")
      const { data, error } = await supabaseAdmin
        .from("ocado_orders")
        .insert({ delivery_date: parsed.deliveryDate })
        .select("*")
        .single()
      if (error) throw error
      order = data
    }

    if (kind === "confirmation" || kind === "changes") {
      const newer = !order.lines_email_at || new Date(email.sentAt) >= new Date(order.lines_email_at)
      const update: Record<string, unknown> = { confirmation_ref: parsed.confirmationRef ?? order.confirmation_ref, updated_at: now }
      // The delivery-day email says what was really picked, so confirmations don't overwrite it
      if (newer && order.source !== "delivery" && order.source !== "receipt") {
        Object.assign(update, {
          delivery_date: parsed.deliveryDate,
          slot: parsed.slot,
          subtotal_pence: parsed.subtotalPence,
          total_pence: parsed.totalPence,
          lines_email_at: email.sentAt,
          status: order.status === "cancelled" ? "ordered" : order.status,
        })
        await replaceLines(order.id, parsed.lines)
      }
      const { error } = await supabaseAdmin.from("ocado_orders").update(update).eq("id", order.id)
      if (error) throw error
    } else if (kind === "cancelled") {
      const { error } = await supabaseAdmin.from("ocado_orders").update({ status: "cancelled", updated_at: now }).eq("id", order.id)
      if (error) throw error
    } else if (kind === "delivery" && order.source !== "receipt") {
      await replaceLines(order.id, parsed.lines)
      const { error } = await supabaseAdmin
        .from("ocado_orders")
        .update({
          source: "delivery",
          status: "delivered",
          order_no: parsed.orderNo,
          slot: parsed.slot ?? order.slot,
          subtotal_pence: parsed.subtotalPence,
          savings_pence: parsed.savingsPence,
          total_pence: parsed.totalPence,
          lines_email_at: email.sentAt,
          updated_at: now,
        })
        .eq("id", order.id)
      if (error) throw error
    } else if (kind === "receipt") {
      if (parsed.returns.length) {
        const { error } = await supabaseAdmin.from("ocado_order_returns").upsert(
          parsed.returns.map((r) => ({
            order_id: order.id,
            product_name: r.name,
            quantity: r.quantity,
            unit_price_pence: r.unitPricePence,
          })),
          { onConflict: "order_id,product_name" },
        )
        if (error) throw error
      }
      const { error } = await supabaseAdmin
        .from("ocado_orders")
        .update({
          status: "delivered",
          order_no: parsed.orderNo ?? order.order_no,
          final_total_pence: parsed.finalTotalPence,
          total_pence: order.total_pence ?? parsed.totalPence,
          updated_at: now,
        })
        .eq("id", order.id)
      if (error) throw error
    }

    await record(email, parsed, "applied")
    return { ...base, kind, status: "applied", note: parsed.warnings.join("; ") || undefined }
  } catch (e: any) {
    const message = e?.message ?? String(e)
    await record(email, parsed, "failed", message)
    return { ...base, kind, status: "failed", note: message }
  }
}

/**
 * Saves one order pasted from the Ocado account. A delivery-day email for the same order
 * wins (it has substitutes and offers in detail); otherwise the account's record is used.
 */
export async function applyPastOrder(o: PastOrder, today = ukDate(new Date().toISOString())): Promise<"added" | "updated" | "kept"> {
  const now = new Date().toISOString()
  const order = await findOrder({ orderNo: o.orderNo, deliveryDate: o.deliveryDate })
  if (order?.source === "delivery" || order?.source === "receipt" || (order && o.status === "cancelled" && order.status !== "cancelled")) {
    if (!order.order_no && o.orderNo) {
      const { error } = await supabaseAdmin.from("ocado_orders").update({ order_no: o.orderNo, updated_at: now }).eq("id", order.id)
      if (error) throw error
    }
    return "kept"
  }
  const fields = {
    delivery_date: o.deliveryDate,
    order_no: o.orderNo ?? order?.order_no ?? null,
    source: "account",
    status: o.status === "cancelled" ? "cancelled" : o.deliveryDate <= today ? "delivered" : "ordered",
    total_pence: o.totalPence ?? order?.total_pence ?? null,
    subtotal_pence: o.lines.reduce((sum, l) => sum + l.pricePence, 0) || null,
    updated_at: now,
  }
  let id: string
  if (order) {
    const { error } = await supabaseAdmin.from("ocado_orders").update(fields).eq("id", order.id)
    if (error) throw error
    id = order.id
  } else {
    const { data, error } = await supabaseAdmin.from("ocado_orders").insert(fields).select("id").single()
    if (error) throw error
    id = data.id
  }
  if (o.status !== "cancelled") await replaceLines(id, o.lines)
  return order ? "updated" : "added"
}

/**
 * Saves a shop's till receipt as a shop trip alongside the Ocado orders, so stock and spending
 * count it. The same receipt saved twice (same shop, day and total) is only kept once.
 */
export async function saveShopReceipt(r: ShopReceipt): Promise<{ id: string; duplicate: boolean }> {
  const sum = receiptSum(r)
  const total = r.totalPence ?? sum
  const { data: same, error: sError } = await supabaseAdmin
    .from("ocado_orders")
    .select("id")
    .eq("store", r.store)
    .eq("delivery_date", r.date)
    .eq("total_pence", total)
    .limit(1)
  if (sError) throw sError
  if (same?.length) return { id: same[0].id, duplicate: true }

  const { data, error } = await supabaseAdmin
    .from("ocado_orders")
    .insert({
      store: r.store,
      delivery_date: r.date,
      source: "shop",
      status: "delivered",
      subtotal_pence: sum + r.savingsPence,
      savings_pence: r.savingsPence || null,
      total_pence: total,
      final_total_pence: total,
    })
    .select("id")
    .single()
  if (error) throw error
  const { error: lError } = await supabaseAdmin.from("ocado_order_lines").insert(
    r.lines.map((l) => ({
      order_id: data.id,
      product_name: l.name,
      quantity: l.quantity,
      price_pence: l.pricePence,
      storage: l.storage,
    })),
  )
  if (lError) {
    await supabaseAdmin.from("ocado_orders").delete().eq("id", data.id)
    throw lError
  }
  return { id: data.id, duplicate: false }
}

/** Removes a shop trip added from a receipt, with its stock. Ocado orders can't be removed this way. */
export async function deleteShopReceipt(id: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin.from("ocado_orders").delete().eq("id", id).eq("source", "shop").select("id")
  if (error) throw error
  return (data?.length ?? 0) > 0
}

/** Product names in orders that haven't been profiled yet */
export async function unprofiledProducts(limit = 200): Promise<string[]> {
  const [lines, profiles] = await Promise.all([
    selectAll((from, to) => supabaseAdmin.from("ocado_order_lines").select("product_name").order("id").range(from, to)),
    selectAll((from, to) => supabaseAdmin.from("product_profiles").select("product_name").order("product_name").range(from, to)),
  ])
  const known = new Set(profiles.map((p) => p.product_name))
  return Array.from(new Set(lines.map((l) => l.product_name)))
    .filter((n) => !known.has(n))
    .slice(0, limit)
}

/** Asks Claude about products not seen before. Returns how many were profiled. */
export async function refreshProfiles(limit = PROFILES_PER_CALL): Promise<number> {
  const names = await unprofiledProducts(limit)
  if (names.length === 0) return 0
  const ingredients = await selectAll((from, to) => supabaseAdmin.from("ingredients").select("item").order("id").range(from, to))
  const keys = Array.from(new Set(ingredients.map((i) => ingredientKey(i.item)).filter(Boolean))).sort()
  const profiles = await profileProducts(names, keys)
  if (profiles.length) {
    const { error: upError } = await supabaseAdmin
      .from("product_profiles")
      .upsert(
        // Same naming as recipe ingredients, so stock and recipes match ("beef mince" → "ground beef")
        profiles.map((p) => ({
          ...p,
          ingredient_key: p.ingredient_key ? ingredientKey(p.ingredient_key) || null : null,
          source: "claude",
          updated_at: new Date().toISOString(),
        })),
        { ignoreDuplicates: true },
      )
    if (upError) throw upError
  }
  return profiles.length
}

/**
 * Builds stock from recent deliveries: what was picked, less what went back at the door.
 * Items changed by hand are left alone. An older pack of the same product is marked as
 * replaced when a newer one arrives.
 */
export async function syncStock(today = ukDate(new Date().toISOString())): Promise<number> {
  const since = addDays(today, -STOCK_WINDOW_DAYS)
  const { data: orders, error } = await supabaseAdmin
    .from("ocado_orders")
    .select("id, delivery_date, ocado_order_lines ( product_name, quantity, use_by, storage ), ocado_order_returns ( product_name, quantity )")
    // Orders with no delivery email yet still count once their day has passed
    .in("status", ["delivered", "ordered"])
    .gte("delivery_date", since)
    .lte("delivery_date", today)
    .order("delivery_date", { ascending: true })
  if (error) throw error
  if (!orders?.length) return 0

  const names = Array.from(new Set(orders.flatMap((o) => o.ocado_order_lines.map((l) => l.product_name))))
  const profiles = await selectIn(names, (chunk) => supabaseAdmin.from("product_profiles").select("*").in("product_name", chunk))
  const profileByName = new Map(profiles.map((p) => [p.product_name, p]))

  const { data: existing, error: eError } = await supabaseAdmin
    .from("stock_items")
    .select("id, order_id, product_name, edited, status")
    .in("order_id", orders.map((o) => o.id))
  if (eError) throw eError
  const existingKey = new Map((existing ?? []).map((s) => [`${s.order_id}|${s.product_name}`, s]))

  const rows: any[] = []
  const removeIds: string[] = []
  for (const order of orders) {
    const qty = new Map<string, number>()
    // From a receipt: Ocado's own use-by day and where it's kept
    const fromReceipt = new Map<string, { use_by: string | null; storage: string | null }>()
    for (const l of order.ocado_order_lines) {
      qty.set(l.product_name, (qty.get(l.product_name) ?? 0) + l.quantity)
      if (l.use_by || l.storage) fromReceipt.set(l.product_name, { use_by: l.use_by, storage: l.storage })
    }
    for (const r of order.ocado_order_returns) qty.set(r.product_name, (qty.get(r.product_name) ?? 0) - r.quantity)
    for (const [name, q] of qty) {
      const profile = profileByName.get(name)
      if (!profile || profile.storage === "none") continue
      const prev = existingKey.get(`${order.id}|${name}`)
      if (prev?.edited) continue
      if (q <= 0) {
        if (prev) removeIds.push(prev.id)
        continue
      }
      const receipt = fromReceipt.get(name)
      const estimate = profile.life_days ? addDays(order.delivery_date, profile.life_days) : null
      rows.push({
        order_id: order.id,
        product_name: name,
        ingredient_key: profile.ingredient_key ? ingredientKey(profile.ingredient_key) || null : null,
        quantity: q,
        arrived_on: order.delivery_date,
        use_by: receipt?.use_by ?? estimate,
        storage: stockStorage(receipt?.storage ?? null, profile.storage),
        status: prev?.status ?? "in_stock",
      })
    }
  }
  if (removeIds.length) {
    const { error: delError } = await supabaseAdmin.from("stock_items").delete().in("id", removeIds)
    if (delError) throw delError
  }
  if (rows.length) {
    const { error: upError } = await supabaseAdmin.from("stock_items").upsert(rows, { onConflict: "order_id,product_name" })
    if (upError) throw upError
  }

  // A newer delivery of the same product means the older pack has most likely gone
  const { data: inStock, error: sError } = await supabaseAdmin
    .from("stock_items")
    .select("id, product_name, arrived_on, edited, storage, frozen, recipe_id")
    .eq("status", "in_stock")
    .order("arrived_on", { ascending: false })
  if (sError) throw sError
  const newest = new Map<string, string>()
  const replaced: string[] = []
  for (const s of inStock ?? []) {
    // Freezer food keeps, so there's often more than one pack of it
    if (s.storage === "freezer" || s.frozen || s.recipe_id) continue
    const latest = newest.get(s.product_name)
    if (!latest) newest.set(s.product_name, s.arrived_on)
    else if (s.arrived_on < latest && !s.edited) replaced.push(s.id)
  }
  if (replaced.length) {
    const { error: rError } = await supabaseAdmin
      .from("stock_items")
      .update({ status: "replaced", finished_at: new Date().toISOString() })
      .in("id", replaced)
    if (rError) throw rError
  }
  // Fresh food a week past its use-by (not frozen, not touched by hand) has almost certainly gone
  const stale = addDays(today, -7)
  const { error: tError } = await supabaseAdmin
    .from("stock_items")
    .update({ status: "used", finished_at: new Date().toISOString() })
    .eq("status", "in_stock")
    .eq("frozen", false)
    .neq("storage", "freezer")
    .eq("edited", false)
    .lt("use_by", stale)
  if (tError) throw tError
  return rows.length
}
