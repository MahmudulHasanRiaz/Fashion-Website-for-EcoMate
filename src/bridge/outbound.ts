import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { signContactCheck, signDelivery } from "./crypto";
import { loadBridgeConfig } from "./config";
import { bridgeLog, orderShape, productShape } from "./handler";
import { assertPublicUrl } from "@/server/ssrf";
import { checkoutLeadShape, reviewShape, shouldEnqueueBridgeWebhook } from "./extensions";

/** Outbound bridge: signed webhook delivery + durable outbox drain (no Redis). */
/** Retry horizon ~37h across 8 attempts, so a day-long EcoMate outage
 *  still delivers without manual intervention. */
export const BACKOFF_SEC = [30, 120, 600, 3600, 21600, 43200, 86400];
export const OUTBOX_MAX_ATTEMPTS = BACKOFF_SEC.length + 1;
/** A `sending` row older than this is a crashed claim (lease expired). */
export const OUTBOX_LEASE_MS = 5 * 60_000;
export function backoffSec(attempts: number): number {
  return BACKOFF_SEC[Math.min(Math.max(attempts - 1, 0), BACKOFF_SEC.length - 1)]!;
}
export function isStaleSending(updatedAt: Date | string, now: number = Date.now()): boolean {
  const t = new Date(updatedAt).getTime();
  return Number.isFinite(t) && now - t > OUTBOX_LEASE_MS;
}
type Row = Record<string, unknown>;
const rows = async (q: ReturnType<typeof sql>): Promise<Row[]> => { const [r] = await getDb().execute(q); return r as unknown as Row[]; };

export async function enqueueOrderWebhook(topic: "order.created" | "order.updated", orderNumber: string) {
  const demo = await rows(sql`SELECT is_demo FROM orders WHERE number = ${orderNumber} LIMIT 1`)
    .catch(() => []);
  if (demo[0]?.is_demo) return false; // demo orders never sync
  const config = await loadBridgeConfig();
  if (!shouldEnqueueBridgeWebhook(config?.webhookUrl)) return false;
  const now = new Date();
  await getDb().execute(sql`INSERT INTO outbox (type,payload,status,attempts,delivery_id,next_attempt_at,created_at,updated_at)
    VALUES (${topic},${JSON.stringify({ number: orderNumber })},'pending',0,${randomUUID()},${now},${now},${now})`);
  drainOutbox().catch(() => {});
  return true;
}

/** product.updated, coalesced: one active row per product (dedupe_key),
 *  payload resolved to current state at drain time. */
export async function enqueueProductUpdated(productId: string, sku?: string): Promise<boolean> {
  const config = await loadBridgeConfig();
  if (!shouldEnqueueBridgeWebhook(config?.webhookUrl)) return false;
  const now = new Date();
  try {
    await getDb().execute(sql`INSERT INTO outbox (type,payload,status,attempts,delivery_id,dedupe_key,next_attempt_at,created_at,updated_at)
      VALUES ('product.updated',${JSON.stringify({ productId, sku: sku ?? null })},'pending',0,${randomUUID()},
        ${`product.updated:${productId}`},${now},${now},${now})`);
  } catch (e) {
    if (!/duplicate entry/i.test(e instanceof Error ? e.message : "")) throw e;
    return false; // already queued — drain sends current state anyway
  }
  drainOutbox().catch(() => {});
  return true;
}

/** Enqueue checkout.lead / review.created when connected; standalone = local only.
 *  Deduped per entity id: an existing pending/sent row for the same id wins,
 *  and the payload carries the entity id so EcoMate can dedupe retries. */
/** Versioned enqueue: dedupe_key carries the entity version (updated_at /
 *  status), so material changes re-send while identical retries coalesce.
 *  The unique dedupe_key makes the check race-safe (no select-then-insert). */
async function enqueueEntityWebhook(
  topic: "checkout.lead" | "review.created", key: "leadId" | "reviewId", id: string, version: string,
): Promise<boolean> {
  const config = await loadBridgeConfig();
  if (!shouldEnqueueBridgeWebhook(config?.webhookUrl)) return false;
  const now = new Date();
  try {
    await getDb().execute(sql`INSERT INTO outbox (type,payload,status,attempts,delivery_id,dedupe_key,next_attempt_at,created_at,updated_at)
      VALUES (${topic},${JSON.stringify({ [key]: id })},'pending',0,${randomUUID()},
        ${`${topic}:${id}:${version}`.slice(0, 191)},${now},${now},${now})`);
  } catch (e) {
    if (!/duplicate entry/i.test(e instanceof Error ? e.message : "")) throw e;
    return false;
  }
  drainOutbox().catch(() => {}); // immediate attempt; cron retries on failure
  return true;
}
export async function enqueueCheckoutLead(leadId: string, converted = false): Promise<boolean> {
  const lead = (await rows(sql`SELECT updated_at, status FROM checkout_leads WHERE id=${leadId} LIMIT 1`))[0];
  const version = converted ? "converted"
    : lead?.updated_at ? String(new Date(lead.updated_at as string).getTime()) : "1";
  return enqueueEntityWebhook("checkout.lead", "leadId", leadId, version);
}
export async function enqueueReviewCreated(reviewId: string): Promise<boolean> {
  const review = (await rows(sql`SELECT updated_at, status FROM reviews WHERE id=${reviewId} LIMIT 1`))[0];
  const version = review
    ? `${String(review.status)}:${review.updated_at ? new Date(review.updated_at as string).getTime() : 0}` : "1";
  return enqueueEntityWebhook("review.created", "reviewId", reviewId, version);
}

/** On (re)registration: enqueue orders/leads that never reached EcoMate
 *  (placed while standalone/disconnected, or dead-lettered). */
export async function backfillBridgeSync(): Promise<{ orders: number; leads: number }> {
  const config = await loadBridgeConfig();
  if (!shouldEnqueueBridgeWebhook(config?.webhookUrl)) return { orders: 0, leads: 0 };
  const now = new Date();
  const unsynced = await rows(sql`SELECT number FROM orders
    WHERE sync_state IN ('local','failed') AND is_demo = 0 ORDER BY created_at LIMIT 500`);
  let orders = 0;
  for (const o of unsynced) {
    const active = await rows(sql`SELECT id FROM outbox WHERE type='order.created'
      AND JSON_UNQUOTE(JSON_EXTRACT(payload, '$.number')) = ${String(o.number)}
      AND status IN ('pending','sending') LIMIT 1`);
    if (active.length) continue;
    await getDb().execute(sql`INSERT INTO outbox (type,payload,status,attempts,delivery_id,next_attempt_at,created_at,updated_at)
      VALUES ('order.created',${JSON.stringify({ number: String(o.number) })},'pending',0,${randomUUID()},${now},${now},${now})`);
    await getDb().execute(sql`UPDATE orders SET sync_state='pending', updated_at=${now} WHERE number=${String(o.number)}`);
    orders++;
  }
  const leads = await rows(sql`SELECT id FROM checkout_leads WHERE status='open' ORDER BY created_at LIMIT 500`);
  let leadCount = 0;
  for (const l of leads) if (await enqueueCheckoutLead(String(l.id)).catch(() => false)) leadCount++;
  if (orders) drainOutbox().catch(() => {});
  return { orders, leads: leadCount };
}

export async function deliverWebhook(topic: string, payload: unknown, fetchFn: typeof fetch = fetch, deliveryId: string = randomUUID()): Promise<{ ok: boolean; error?: string }> {
  // Purchase is EcoMate's event when connected: never emit it on any
  // webhook topic from the starter, whatever a queued row claims.
  if (/purchase/i.test(topic)) return { ok: false, error: "purchase topic suppressed" };
  const config = await loadBridgeConfig();
  if (!config?.webhookUrl) return { ok: false, error: "webhook not registered" };
  if (!config.webhookSecret) return { ok: false, error: "no-secret-configured" };
  const rawBody = JSON.stringify(payload);
  if (Buffer.byteLength(rawBody) > 256 * 1024) return { ok: false, error: "payload too large" };
  const ts = Math.floor(Date.now() / 1000); // deliveryId is stable per outbox row (retry dedupe)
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

/** Drain due outbox rows. Claimed by status flip (lease in updated_at); retries with backoff, DEAD after OUTBOX_MAX_ATTEMPTS. */
export const OUTBOX_CONCURRENCY = 4;
export const OUTBOX_BUDGET_MS = 25_000;
export async function drainOutbox(
  fetchFn: typeof fetch = fetch, limit = 20,
  opts: { concurrency?: number; budgetMs?: number } = {},
): Promise<{ sent: number; failed: number; dead: number }> {
  const concurrency = Math.min(8, Math.max(1, opts.concurrency ?? OUTBOX_CONCURRENCY));
  const budgetMs = Math.min(120_000, Math.max(1_000, opts.budgetMs ?? OUTBOX_BUDGET_MS));
  // Pause (never burn attempts) while no webhook is registered — rows wait
  // for reconnect/backfill instead of dead-lettering during a disconnect.
  const config = await loadBridgeConfig().catch(() => null);
  if (!config?.webhookUrl) return { sent: 0, failed: 0, dead: 0 };
  // Reclaim crashed claims: a process that died mid-delivery leaves the
  // row in `sending`; after the lease it goes back to pending.
  await getDb().execute(sql`UPDATE outbox SET status='pending', next_attempt_at=${new Date()}, last_error='reclaimed after interrupted delivery'
    WHERE status='sending' AND updated_at < ${new Date(Date.now() - OUTBOX_LEASE_MS)}`).catch(() => {});
  const deadline = Date.now() + budgetMs;
  let sent = 0, failed = 0, dead = 0;
  const processRow = async (row: Row): Promise<"sent" | "failed" | "dead" | "skip"> => {
  const claim = await getDb().execute(sql`UPDATE outbox SET status='sending', updated_at=${new Date()} WHERE id=${Number(row.id)} AND status='pending'`);
  if (Number((claim[0] as unknown as { affectedRows: number }).affectedRows) === 0) return "skip";
  const payload = typeof row.payload === "string" ? JSON.parse(row.payload) : row.payload;
  let body: unknown = payload;
  if (String(row.type).startsWith("order.") && payload?.number) {
    const order = (await rows(sql`SELECT * FROM orders WHERE number=${String(payload.number)} LIMIT 1`))[0];
    if (!order) { await getDb().execute(sql`UPDATE outbox SET status='dead', last_error='order missing', updated_at=${new Date()} WHERE id=${Number(row.id)}`); return "dead"; }
    if (order.is_demo) { await getDb().execute(sql`UPDATE outbox SET status='dead', last_error='demo order excluded from bridge sync', updated_at=${new Date()} WHERE id=${Number(row.id)}`); return "dead"; }
    body = await orderShape(order);
  }
  if (row.type === "checkout.lead" && payload?.leadId) {
    const lead = (await rows(sql`SELECT * FROM checkout_leads WHERE id=${String(payload.leadId)} LIMIT 1`))[0];
    if (!lead) { await getDb().execute(sql`UPDATE outbox SET status='dead', last_error='lead missing', updated_at=${new Date()} WHERE id=${Number(row.id)}`); return "dead"; }
    body = checkoutLeadShape(lead);
  }
  if (row.type === "product.updated" && payload?.productId) {
    const product = (await rows(sql`SELECT * FROM products WHERE id=${String(payload.productId)} LIMIT 1`))[0];
    body = product ? await productShape(product)
      : { id: String(payload.productId), sku: payload.sku ?? null, deleted: true };
  }
  if (row.type === "review.created" && payload?.reviewId) {
    const review = (await rows(sql`SELECT r.*, p.sku AS product_sku FROM reviews r JOIN products p ON p.id=r.product_id WHERE r.id=${String(payload.reviewId)} LIMIT 1`))[0];
    if (!review) { await getDb().execute(sql`UPDATE outbox SET status='dead', last_error='review missing', updated_at=${new Date()} WHERE id=${Number(row.id)}`); return "dead"; }
    body = reviewShape(review, String(review.product_sku));
  }
  const result = await deliverWebhook(String(row.type), body, fetchFn,
    row.delivery_id ? String(row.delivery_id) : randomUUID());
  const attempts = Number(row.attempts) + 1;
  if (result.ok) {
    await getDb().execute(sql`UPDATE outbox SET status='sent', attempts=${attempts}, dedupe_key=NULL, updated_at=${new Date()} WHERE id=${Number(row.id)}`);
    await getDb().execute(sql`INSERT INTO settings (\`key\`, value, updated_at) VALUES ('bridge_last_delivery_ok', ${JSON.stringify(new Date().toISOString())}, ${new Date()})
      ON DUPLICATE KEY UPDATE value=VALUES(value), updated_at=VALUES(updated_at)`).catch(() => {});
    if (payload?.number) await getDb().execute(sql`UPDATE orders SET sync_state='synced', updated_at=${new Date()} WHERE number=${String(payload.number)}`);
    if (payload?.leadId) await getDb().execute(sql`UPDATE checkout_leads SET status='synced', updated_at=${new Date()} WHERE id=${String(payload.leadId)} AND status='open'`);
    await bridgeLog("outbound", String(row.type), "ok", String(payload?.number ?? ""));
    return "sent";
  } else if (attempts >= OUTBOX_MAX_ATTEMPTS) {
    await getDb().execute(sql`UPDATE outbox SET status='dead', attempts=${attempts}, dedupe_key=NULL, last_error=${result.error ?? "failed"}, updated_at=${new Date()} WHERE id=${Number(row.id)}`);
    if (payload?.number) await getDb().execute(sql`UPDATE orders SET sync_state='failed', updated_at=${new Date()} WHERE number=${String(payload.number)}`);
    await bridgeLog("outbound", String(row.type), "error", result.error);
    return "dead";
  } else {
    const next = new Date(Date.now() + backoffSec(attempts) * 1000);
    await getDb().execute(sql`UPDATE outbox SET status='pending', attempts=${attempts}, next_attempt_at=${next}, last_error=${result.error ?? "failed"}, updated_at=${new Date()} WHERE id=${Number(row.id)}`);
    return "failed";
  }
  };
  // Bounded concurrency with per-entity serialisation: different orders
  // deliver in parallel, events for the SAME order/lead/product/review
  // never overtake each other. Stops claiming new rows at the time
  // budget so a cron call cannot run unbounded on shared hosting.
  const entityKey = (row: Row): string => {
    const payload = typeof row.payload === "string" ? JSON.parse(row.payload) : row.payload;
    return String(payload?.number ?? payload?.leadId ?? payload?.productId ?? payload?.reviewId ?? row.id);
  };
  while (Date.now() < deadline) {
    const now = new Date(Date.now() + 2000); // +2s: DATETIME second-rounding must not hide just-enqueued rows
    const due = await rows(sql`SELECT * FROM outbox WHERE status='pending' AND next_attempt_at <= ${now} ORDER BY id LIMIT ${limit}`);
    if (!due.length) break;
    const inFlightKeys = new Set<string>();
    const worker = async () => {
      while (due.length > 0 && Date.now() < deadline) {
        // Pick the next row whose entity is not already in flight.
        let idx = -1;
        for (let i = 0; i < due.length; i++) {
          if (!inFlightKeys.has(entityKey(due[i]!))) { idx = i; break; }
        }
        if (idx === -1) { await new Promise((r) => setTimeout(r, 25)); continue; }
        const row = due[idx]!;
        due.splice(idx, 1);
        const key = entityKey(row);
        inFlightKeys.add(key);
        try {
          const outcome = await processRow(row);
          if (outcome === "sent") sent++;
          else if (outcome === "failed") failed++;
          else if (outcome === "dead") dead++;
        } finally { inFlightKeys.delete(key); }
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, due.length) }, worker));
    if (due.length && Date.now() >= deadline) break;
    // A full batch may mean more are due; loop until drained or budget hit.
    // (Rows that failed have a future next_attempt_at, so no busy loop.)
    if (sent + failed + dead === 0) break;
  }
  return { sent, failed, dead };
}

/** Contact-check against EcoMate (protocol §8). Fail-open on network/config
 *  errors: enforcement is ours, availability wins. Verdicts are cached
 *  60s per phone+ip and the timeout is short, so a hanging EcoMate adds
 *  at most ~2.5s once a minute per shopper instead of every checkout (O9). */
const contactCheckCache = new Map<string, { blocked: boolean; reasons: string[]; at: number }>();
export async function ecomateContactCheck(phone: string, ip: string | null, fetchFn: typeof fetch = fetch): Promise<{ blocked: boolean; reasons: string[] }> {
  const cacheKey = `${phone}|${ip ?? ""}`;
  const cached = contactCheckCache.get(cacheKey);
  if (cached && Date.now() - cached.at < 60_000)
    return { blocked: cached.blocked, reasons: cached.reasons };
  const config = await loadBridgeConfig();
  if (!config?.ecomateApiBase || !config.storeKey || !config.webhookSecret) return { blocked: false, reasons: [] };
  const ts = Math.floor(Date.now() / 1000);
  const signature = signContactCheck(config.webhookSecret, phone, ip ?? "", ts);
  const url = `${config.ecomateApiBase.replace(/\/$/, "")}/api/store-bridge/v1/contact-check?storeId=${encodeURIComponent(config.storeKey)}&phone=${encodeURIComponent(phone)}&ip=${encodeURIComponent(ip ?? "")}&timestamp=${ts}&signature=${signature}`;
  try {
    await assertPublicUrl(url);
    const res = await fetchFn(url, { redirect: "error", signal: AbortSignal.timeout(2500) });
    if (!res.ok) return { blocked: false, reasons: [] };
    const data = (await res.json()) as { blocked?: boolean; reasons?: string[] };
    const verdict = { blocked: Boolean(data.blocked), reasons: data.reasons ?? [] };
    if (contactCheckCache.size > 5000) contactCheckCache.clear();
    contactCheckCache.set(cacheKey, { ...verdict, at: Date.now() });
    return verdict;
  } catch { return { blocked: false, reasons: [] }; }
}
