import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import {
  canTransitionWithPayment, coupledPaymentStatus, isOrderStatus, shouldReleaseStock,
  transitionRequiresManager, unpaidManualBlock,
  ORDER_STATUS_LABELS, type OrderStatus,
} from "@/commerce/order-status";
import { refreshProductDenorm } from "@/server/catalog/denorm";

/**
 * THE order transition service — admin UI and bridge status push both go
 * through here, so membership, the transition map, restock / sold_count /
 * coupon reversal (once only, in the same transaction) and payment coupling
 * can never diverge between surfaces.
 */
export interface CourierPatch {
  name?: string | null; trackingId?: string | null; trackingUrl?: string | null;
}
export interface TransitionOptions {
  /** admin/local changes enqueue order.updated; bridge pushes do not echo. */
  source: "admin" | "bridge";
  courier?: CourierPatch; // keys present (incl. null) are written; absent = keep
  note?: string | null;   // undefined = keep, null = clear
  lastPushedStatus?: string;
  /** Explicit manager override: ship/deliver despite unverified manual payment. */
  allowUnpaidManual?: boolean;
  /** Admin actor role: staff may not cancel/refund (manager+ only). */
  actorRole?: string;
}
export type TransitionResult =
  | { ok: true; status: OrderStatus; unchanged: boolean }
  | { ok: false; error: string; status: number };

type Row = Record<string, unknown>;
const rowsOf = (r: unknown): Row[] => (r as [Row[]])[0] ?? [];

async function enqueueOrderUpdated(
  tx: { execute: (q: ReturnType<typeof sql>) => Promise<unknown> }, number: string, now: Date,
) {
  const setting = rowsOf(await tx.execute(
    sql`SELECT value FROM settings WHERE \`key\` = 'ecomate_connected' LIMIT 1`))[0];
  const connected = setting?.value === true || setting?.value === 1 || setting?.value === "true";
  if (!connected) return;
  await tx.execute(sql`INSERT INTO outbox (type,payload,status,attempts,delivery_id,next_attempt_at,created_at,updated_at)
    VALUES ('order.updated',${JSON.stringify({ number })},'pending',0,${randomUUID()},${now},${now},${now})`);
}

export async function transitionOrder(
  number: string, toRaw: string, opts: TransitionOptions,
): Promise<TransitionResult> {
  if (!isOrderStatus(toRaw))
    return { ok: false, error: `Unknown order status: ${toRaw}`, status: 422 };
  const to = toRaw;
  const db = getDb();
  let result: TransitionResult = { ok: false, error: "Order not found", status: 404 };
  await db.transaction(async (tx) => {
    const order = rowsOf(await tx.execute(
      sql`SELECT * FROM orders WHERE number = ${number} LIMIT 1 FOR UPDATE`))[0];
    if (!order) return;
    const from = String(order.status);
    if (opts.source === "admin" && opts.actorRole === "staff" &&
        from !== to && transitionRequiresManager(to)) {
      result = { ok: false, status: 403,
        error: "Cancelling or refunding an order needs a Manager or Owner." };
      return;
    }
    if (!isOrderStatus(from) ||
        !canTransitionWithPayment(from, to, String(order.payment_status))) {
      result = {
        ok: false, status: 422,
        error: `Cannot move an order from ${isOrderStatus(from) ? ORDER_STATUS_LABELS[from] : from} to ${ORDER_STATUS_LABELS[to]}`,
      };
      return;
    }
    const now = new Date();
    const courierName = opts.courier && "name" in opts.courier ? opts.courier.name : (order.courier_name as string | null);
    const courierTrackingId = opts.courier && "trackingId" in opts.courier ? opts.courier.trackingId : (order.courier_tracking_id as string | null);
    const courierTrackingUrl = opts.courier && "trackingUrl" in opts.courier ? opts.courier.trackingUrl : (order.courier_tracking_url as string | null);
    const note = opts.note !== undefined ? opts.note : (order.status_note as string | null);
    const unchanged = from === to
      && (order.courier_name ?? null) === (courierName ?? null)
      && (order.courier_tracking_id ?? null) === (courierTrackingId ?? null)
      && (order.courier_tracking_url ?? null) === (courierTrackingUrl ?? null)
      && (order.status_note ?? null) === (note ?? null);
    if (unchanged && opts.lastPushedStatus === undefined) {
      result = { ok: true, status: to, unchanged: true };
      return;
    }
    // Unverified manual payment must not ship/deliver without an explicit
    // override (admin checkbox / bridge caller passing the flag).
    if (from !== to) {
      const block = unpaidManualBlock(to, String(order.payment_method),
        String(order.payment_status), Boolean(opts.allowUnpaidManual));
      if (block) { result = { ok: false, status: 422, error: block }; return; }
    }

    // Restock / sold_count / coupon reversal — once only.
    const release = shouldReleaseStock(from, to, Boolean(order.stock_released_at));
    if (release) {
      const items = rowsOf(await tx.execute(
        sql`SELECT * FROM order_items WHERE order_id = ${Number(order.id)}`));
      const productIds = new Set<string>();
      for (const item of items) {
        const qty = Number(item.qty);
        if (item.variant_id) {
          // Only tracked (local quantity) stock is restocked; EcoMate
          // status-only variants stay governed by EcoMate stock pushes.
          await tx.execute(sql`UPDATE variants
            SET stock_qty = stock_qty + ${qty}, stock_status = 'in_stock', updated_at = ${now}
            WHERE id = ${String(item.variant_id)} AND stock_tracked = 1`);
        }
        if (item.product_id) {
          await tx.execute(sql`UPDATE products
            SET sold_count = GREATEST(0, sold_count - ${qty}) WHERE id = ${String(item.product_id)}`);
          productIds.add(String(item.product_id));
        }
      }
      if (order.coupon_code)
        await tx.execute(sql`UPDATE coupons SET used_count = GREATEST(0, used_count - 1)
          WHERE code = ${String(order.coupon_code)}`);
      for (const pid of productIds) await refreshProductDenorm(pid, tx);
    }

    const coupled = coupledPaymentStatus(to, String(order.payment_method), String(order.payment_status));
    await tx.execute(sql`UPDATE orders SET
      status = ${to},
      payment_status = ${coupled ?? String(order.payment_status)},
      payment_verified_at = ${coupled === "paid" && !order.payment_verified_at ? now : (order.payment_verified_at as Date | null)},
      stock_released_at = ${release ? now : (order.stock_released_at as Date | null)},
      courier_name = ${courierName ?? null},
      courier_tracking_id = ${courierTrackingId ?? null},
      courier_tracking_url = ${courierTrackingUrl ?? null},
      status_note = ${note ?? null},
      last_pushed_status = ${opts.lastPushedStatus ?? (order.last_pushed_status as string | null)},
      updated_at = ${now}
      WHERE id = ${Number(order.id)}`);
    // Demo orders never sync to EcoMate.
    if (opts.source === "admin" && !unchanged && !order.is_demo)
      await enqueueOrderUpdated(tx, number, now);
    result = { ok: true, status: to, unchanged };
  });
  return result;
}

/**
 * Manual-payment verification with state/method guards. Local (admin) use:
 * manual + pending_verification only, never on cancelled/returned/refunded.
 * Bridge sync-back may also mark COD paid / reopen verification, but a
 * rejection still requires a manual payment awaiting verification.
 */
export async function applyPaymentVerdict(
  number: string, verdict: "paid" | "rejected" | "pending_verification" | "refunded",
  source: "admin" | "bridge",
): Promise<{ ok: true; paymentStatus: string } | { ok: false; error: string; status: number }> {
  const db = getDb();
  let result: { ok: true; paymentStatus: string } | { ok: false; error: string; status: number } =
    { ok: false, error: "Order not found", status: 404 };
  await db.transaction(async (tx) => {
    const order = rowsOf(await tx.execute(
      sql`SELECT * FROM orders WHERE number = ${number} LIMIT 1 FOR UPDATE`))[0];
    if (!order) return;
    const method = String(order.payment_method);
    const current = String(order.payment_status);
    const status = String(order.status);
    const guard = (msg: string) => { result = { ok: false, error: msg, status: 422 }; };
    // Refund close-out: refund_due -> refunded is the one payment change
    // allowed on a cancelled order (manager action / EcoMate sync-back).
    if (verdict === "refunded") {
      if (current !== "refund_due")
        return guard(`No refund is due on this order (payment is ${current.replaceAll("_", " ")})`);
    } else if (["cancelled", "returned", "refunded"].includes(status))
      return guard(`Payment cannot change on a ${status} order`);
    if (verdict === "rejected" && !(method === "manual" && current === "pending_verification"))
      return guard("Only a manual payment awaiting verification can be rejected");
    if (source === "admin" && verdict !== "refunded" &&
        !(method === "manual" && current === "pending_verification"))
      return guard("Only a manual payment awaiting verification can be verified here");
    if (verdict === "paid" && !["unpaid", "pending_verification"].includes(current))
      return guard(`Payment is already ${current.replaceAll("_", " ")}`);
    if (verdict === "pending_verification" && !(method === "manual" && ["rejected", "unpaid"].includes(current)))
      return guard("Only a manual payment can return to pending verification");
    const now = new Date();
    await tx.execute(sql`UPDATE orders SET payment_status = ${verdict},
      payment_verified_at = ${verdict === "pending_verification" ? null : now},
      updated_at = ${now} WHERE id = ${Number(order.id)}`);
    if (source === "admin" && !order.is_demo) await enqueueOrderUpdated(tx, number, now);
    result = { ok: true, paymentStatus: verdict };
  });
  return result;
}
