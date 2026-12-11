import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { normalizePhone } from "./place-order";
import { pickAttribution } from "@/bridge/tracking";

export interface LeadInput {
  name?: string; phone?: string; email?: string;
  items?: { variantId: string; qty: number }[];
  attribution?: Record<string, string>;
}
const PHONE_RE = /^(\+880|880|0)1[3-9]\d{8}$/;

/** Capture/update an incomplete-checkout lead. Prices resolved server-side,
 *  never trusted from the client. One open lead per phone (updated in place).
 *  When EcoMate-connected, enqueues the checkout.lead webhook (deduped). */
export async function captureCheckoutLead(input: LeadInput): Promise<{ ok: boolean }> {
  const phone = normalizePhone(input.phone ?? "");
  if (!PHONE_RE.test(phone.replace("+", "")) && !PHONE_RE.test(input.phone ?? "")) return { ok: false };
  const items = Array.isArray(input.items) ? input.items.slice(0, 50) : [];
  if (!items.length || items.some((i) => !i?.variantId)) return { ok: false };
  const db = getDb();
  const ids = [...new Set(items.map((i) => i.variantId))];
  const [variantRows] = await db.execute(sql`
    SELECT v.id, v.sku, v.price FROM variants v JOIN products p ON p.id = v.product_id
    WHERE v.id IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)}) AND p.status='published'`);
  const variants = new Map((variantRows as unknown as Record<string, unknown>[]).map((v) => [String(v.id), v]));
  // Blocked contacts never generate (synced) incomplete orders.
  const [blockedRows] = await db.execute(sql`SELECT id FROM blocked_contacts
    WHERE phone = ${phone} OR phone = ${input.phone ?? ""} LIMIT 1`);
  if ((blockedRows as unknown as unknown[]).length) return { ok: false };
  // Aggregate duplicate variant lines like place-order does.
  const aggregated = new Map<string, number>();
  for (const i of items)
    aggregated.set(i.variantId, (aggregated.get(i.variantId) ?? 0) +
      Math.max(1, Math.min(99, Math.floor(Number(i.qty) || 1))));
  const lines: { sku: string; quantity: number; pricePoisha: number }[] = [];
  let subtotal = 0;
  for (const [variantId, qtyRaw] of aggregated) {
    const v = variants.get(variantId);
    if (!v) continue;
    const qty = Math.min(99, qtyRaw);
    lines.push({ sku: String(v.sku), quantity: qty, pricePoisha: Number(v.price) });
    subtotal += Number(v.price) * qty;
  }
  if (!lines.length) return { ok: false };
  const now = new Date();
  const name = input.name?.trim().slice(0, 255) || null;
  const email = input.email?.trim().slice(0, 255) || null;
  const attribution = input.attribution ? pickAttribution(input.attribution) : {};
  // Reuse the active (open OR synced) lead per phone — a synced lead that
  // keeps changing updates in place and re-enqueues a versioned webhook,
  // instead of spawning duplicate incomplete orders in EcoMate. The unique
  // active_phone generated column makes concurrent captures race-safe:
  // the loser of the insert race updates the winner's row.
  const findActive = async () => {
    const [r] = await db.execute(sql`SELECT id FROM checkout_leads
      WHERE phone=${phone} AND status IN ('open','synced') ORDER BY created_at DESC LIMIT 1`);
    return (r as unknown as Record<string, unknown>[])[0];
  };
  let leadId: string;
  const existing = await findActive();
  if (existing) {
    leadId = String(existing.id);
    await db.execute(sql`UPDATE checkout_leads SET name=${name}, email=${email}, items=${JSON.stringify(lines)},
      subtotal=${subtotal}, attribution=${JSON.stringify(attribution)}, updated_at=${now} WHERE id=${leadId}`);
  } else {
    leadId = randomUUID();
    try {
      await db.execute(sql`INSERT INTO checkout_leads (id,name,phone,email,items,subtotal,status,attribution,created_at,updated_at)
        VALUES (${leadId},${name},${phone},${email},${JSON.stringify(lines)},${subtotal},'open',${JSON.stringify(attribution)},${now},${now})`);
    } catch (e) {
      if (!/duplicate entry/i.test(e instanceof Error ? e.message : "")) throw e;
      const winner = await findActive();
      if (!winner) throw e;
      leadId = String(winner.id);
      await db.execute(sql`UPDATE checkout_leads SET name=${name}, email=${email}, items=${JSON.stringify(lines)},
        subtotal=${subtotal}, attribution=${JSON.stringify(attribution)}, updated_at=${now} WHERE id=${leadId}`);
    }
  }
  const { enqueueCheckoutLead } = await import("@/bridge/outbound");
  await enqueueCheckoutLead(leadId).catch(() => false); // standalone: local only
  return { ok: true };
}
