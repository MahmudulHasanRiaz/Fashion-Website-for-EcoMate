import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { signContactCheck, signDelivery } from "./crypto";
import { loadBridgeConfig } from "./config";
import { bridgeLog, orderShape } from "./handler";
import { assertPublicUrl } from "@/server/ssrf";
import { checkoutLeadShape, reviewShape, shouldEnqueueBridgeWebhook } from "./extensions";

/** Outbound bridge: signed webhook delivery + durable outbox drain (no Redis). */
const BACKOFF_SEC = [30, 120, 600, 3600, 21600];
type Row = Record<string, unknown>;
const rows = async (q: ReturnType<typeof sql>): Promise<Row[]> => { const [r] = await getDb().execute(q); return r as unknown as Row[]; };

export async function enqueueOrderWebhook(topic: "order.created" | "order.updated", orderNumber: string) {
  const now = new Date();
  await getDb().execute(sql`INSERT INTO outbox (type,payload,status,attempts,next_attempt_at,created_at,updated_at)
    VALUES (${topic},${JSON.stringify({ number: orderNumber })},'pending',0,${now},${now},${now})`);
}

/** Enqueue checkout.lead / review.created when connected; standalone = local only.
 *  Deduped per entity id: an existing pending/sent row for the same id wins,
 *  and the payload carries the entity id so EcoMate can dedupe retries. */
async function enqueueEntityWebhook(topic: "checkout.lead" | "review.created", key: "leadId" | "reviewId", id: string): Promise<boolean> {
  const config = await loadBridgeConfig();
  if (!shouldEnqueueBridgeWebhook(config?.webhookUrl)) return false;
  const existing = await rows(sql`SELECT id FROM outbox WHERE type=${topic}
    AND JSON_UNQUOTE(JSON_EXTRACT(payload, ${"$." + key})) = ${id} AND status IN ('pending','sending','sent') LIMIT 1`);
  if (existing.length) return false;
  const now = new Date();
  await getDb().execute(sql`INSERT INTO outbox (type,payload,status,attempts,next_attempt_at,created_at,updated_at)
    VALUES (${topic},${JSON.stringify({ [key]: id })},'pending',0,${now},${now},${now})`);
  drainOutbox().catch(() => {}); // immediate attempt; cron retries on failure
  return true;
}
export const enqueueCheckoutLead = (leadId: string) => enqueueEntityWebhook("checkout.lead", "leadId", leadId);
export const enqueueReviewCreated = (reviewId: string) => enqueueEntityWebhook("review.created", "reviewId", reviewId);

export async function deliverWebhook(topic: string, payload: unknown, fetchFn: typeof fetch = fetch): Promise<{ ok: boolean; error?: string }> {
  const config = await loadBridgeConfig();
  if (!config?.webhookUrl) return { ok: false, error: "webhook not registered" };
  if (!config.webhookSecret) return { ok: false, error: "no-secret-configured" };
  const rawBody = JSON.stringify(payload);
  if (Buffer.byteLength(rawBody) > 256 * 1024) return { ok: false, error: "payload too large" };
  const deliveryId = randomUUID(); const ts = Math.floor(Date.now() / 1000);
  try {
    await assertPublicUrl(config.webhookUrl);
    const res = await fetchFn(config.webhookUrl, {
      redirect: "error",
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-ecomate-signature": signDelivery(config.webhookSecret, deliveryId, ts, rawBody),
        "x-ecomate-delivery-id": deliveryId,
        "x-ecomate-timestamp": String(ts),
        "x-ecomate-topic": topic,
      },
      body: rawBody, signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return { ok: false, error: `EcoMate answered ${res.status}` };
    return { ok: true };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : "network error" }; }
}

/** Drain due outbox rows. Claimed by status flip; retries with backoff, DEAD after 5 attempts. */
export async function drainOutbox(fetchFn: typeof fetch = fetch, limit = 20): Promise<{ sent: number; failed: number; dead: number }> {
  const now = new Date(Date.now() + 2000); // +2s: DATETIME second-rounding must not hide just-enqueued rows
  const due = await rows(sql`SELECT * FROM outbox WHERE status='pending' AND next_attempt_at <= ${now} ORDER BY id LIMIT ${limit}`);
  let sent = 0, failed = 0, dead = 0;
  for (const row of due) {
    const claim = await getDb().execute(sql`UPDATE outbox SET status='sending', updated_at=${new Date()} WHERE id=${Number(row.id)} AND status='pending'`);
    if (Number((claim[0] as unknown as { affectedRows: number }).affectedRows) === 0) continue;
    const payload = typeof row.payload === "string" ? JSON.parse(row.payload) : row.payload;
    let body: unknown = payload;
    if (String(row.type).startsWith("order.") && payload?.number) {
      const order = (await rows(sql`SELECT * FROM orders WHERE number=${String(payload.number)} LIMIT 1`))[0];
      if (!order) { await getDb().execute(sql`UPDATE outbox SET status='dead', last_error='order missing', updated_at=${new Date()} WHERE id=${Number(row.id)}`); dead++; continue; }
      body = await orderShape(order);
    }
    if (row.type === "checkout.lead" && payload?.leadId) {
      const lead = (await rows(sql`SELECT * FROM checkout_leads WHERE id=${String(payload.leadId)} LIMIT 1`))[0];
      if (!lead) { await getDb().execute(sql`UPDATE outbox SET status='dead', last_error='lead missing', updated_at=${new Date()} WHERE id=${Number(row.id)}`); dead++; continue; }
      body = checkoutLeadShape(lead);
    }
    if (row.type === "review.created" && payload?.reviewId) {
      const review = (await rows(sql`SELECT r.*, p.sku AS product_sku FROM reviews r JOIN products p ON p.id=r.product_id WHERE r.id=${String(payload.reviewId)} LIMIT 1`))[0];
      if (!review) { await getDb().execute(sql`UPDATE outbox SET status='dead', last_error='review missing', updated_at=${new Date()} WHERE id=${Number(row.id)}`); dead++; continue; }
      body = reviewShape(review, String(review.product_sku));
    }
    const result = await deliverWebhook(String(row.type), body, fetchFn);
    const attempts = Number(row.attempts) + 1;
    if (result.ok) {
      await getDb().execute(sql`UPDATE outbox SET status='sent', attempts=${attempts}, updated_at=${new Date()} WHERE id=${Number(row.id)}`);
      if (payload?.number) await getDb().execute(sql`UPDATE orders SET sync_state='synced', updated_at=${new Date()} WHERE number=${String(payload.number)}`);
      if (payload?.leadId) await getDb().execute(sql`UPDATE checkout_leads SET status='synced', updated_at=${new Date()} WHERE id=${String(payload.leadId)} AND status='open'`);
      await bridgeLog("outbound", String(row.type), "ok", String(payload?.number ?? ""));
      sent++;
    } else if (attempts >= 5) {
      await getDb().execute(sql`UPDATE outbox SET status='dead', attempts=${attempts}, last_error=${result.error ?? "failed"}, updated_at=${new Date()} WHERE id=${Number(row.id)}`);
      if (payload?.number) await getDb().execute(sql`UPDATE orders SET sync_state='failed', updated_at=${new Date()} WHERE number=${String(payload.number)}`);
      await bridgeLog("outbound", String(row.type), "error", result.error);
      dead++;
    } else {
      const next = new Date(Date.now() + (BACKOFF_SEC[attempts - 1] ?? 21600) * 1000);
      await getDb().execute(sql`UPDATE outbox SET status='pending', attempts=${attempts}, next_attempt_at=${next}, last_error=${result.error ?? "failed"}, updated_at=${new Date()} WHERE id=${Number(row.id)}`);
      failed++;
    }
  }
  return { sent, failed, dead };
}

/** Contact-check against EcoMate (protocol §8). Fail-open on network/config errors: enforcement is ours, availability wins. */
export async function ecomateContactCheck(phone: string, ip: string | null, fetchFn: typeof fetch = fetch): Promise<{ blocked: boolean; reasons: string[] }> {
  const config = await loadBridgeConfig();
  if (!config?.ecomateApiBase || !config.storeKey || !config.webhookSecret) return { blocked: false, reasons: [] };
  const ts = Math.floor(Date.now() / 1000);
  const signature = signContactCheck(config.webhookSecret, phone, ip ?? "", ts);
  const url = `${config.ecomateApiBase.replace(/\/$/, "")}/api/store-bridge/v1/contact-check?storeId=${encodeURIComponent(config.storeKey)}&phone=${encodeURIComponent(phone)}&ip=${encodeURIComponent(ip ?? "")}&timestamp=${ts}&signature=${signature}`;
  try {
    await assertPublicUrl(url);
    const res = await fetchFn(url, { redirect: "error", signal: AbortSignal.timeout(5000) });
    if (!res.ok) return { blocked: false, reasons: [] };
    const data = (await res.json()) as { blocked?: boolean; reasons?: string[] };
    return { blocked: Boolean(data.blocked), reasons: data.reasons ?? [] };
  } catch { return { blocked: false, reasons: [] }; }
}
