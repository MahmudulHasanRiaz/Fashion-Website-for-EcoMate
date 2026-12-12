import { createHash, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { loadStoreConfig } from "@/server/settings/load";
import { normalizeDistrictName, shippingChargeStrict } from "@/commerce/shipping";
import { couponDiscount, type CouponRule } from "@/commerce/coupon";
import { canonicalOrderPayload, isValidIdempotencyKey, normalizeTransactionId, qtyError, MAX_POISHA } from "@/commerce/checkout";
import { isFakeGatewayAccount } from "@/commerce/demo";
import { isValidBdPhone, normalizePhone } from "@/lib/phone";
import { pickAttribution } from "@/bridge/tracking";
import { DISTRICTS, canonicalThana } from "@/features/checkout/districts";
import { refreshProductDenorm } from "@/server/catalog/denorm";
import { isManualOrderSource, manualOrderTotals, type ManualOrderSource } from "@/commerce/manual-order";
import { formatOrderNumber, orderDayKey } from "@/commerce/order-number";

export { normalizePhone };

export interface CheckoutInput {
  name: string; phone: string; email?: string;
  district?: string; thana?: string; addressLine: string;
  shippingOptionId?: string;
  paymentMethod: "cod" | "manual";
  manualGatewayId?: string; transactionId?: string; senderNumber?: string;
  couponCode?: string;
  idempotencyKey?: string;
  items: { variantId: string; qty: number }[];
  attribution?: Record<string, string>;
}
export type PlaceOrderResult =
  | { ok: true; number: string; total: number; replayed?: boolean }
  | { ok: false; error: string; status: number; code?: "blocked" };

/**
 * Admin manual-order options. Deliberately a separate server-only
 * parameter, never part of CheckoutInput: the public checkout route
 * passes the request body straight in, so privileged fields (discount,
 * delivery override, blocked override) must not be client-settable.
 */
export interface ManualOrderOptions {
  source: ManualOrderSource;
  note?: string;
  /** Poisha; null/undefined = auto charge from shipping settings. */
  deliveryOverride?: number | null;
  /** Extra by-hand discount, poisha (stacks with coupon, capped). */
  manualDiscount?: number;
  /** Admin confirmed past a blocked-contact warning. */
  allowBlocked?: boolean;
  createdBy?: string;
}

type Row = Record<string, unknown>;
const rowsOf = (r: unknown): Row[] => (r as [Row[]])[0] ?? [];
const isDup = (e: unknown, keyPart: string): boolean => {
  const msg = e instanceof Error ? e.message : "";
  return /duplicate entry|ER_DUP_ENTRY/i.test(msg) && msg.toLowerCase().includes(keyPart);
};
/** Transient DB contention (deadlock / lock-wait timeout): the whole
 *  transaction rolled back, so retrying is safe and usually succeeds.
 *  Without this a contended counter/coupon row hung until the host
 *  killed the request (bare 500 / timeout at checkout). */
export function isRetryableDbError(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : String(e ?? "");
  const code = (e as { code?: string; errno?: number } | null)?.code ?? "";
  const errno = (e as { errno?: number } | null)?.errno;
  return code === "ER_LOCK_DEADLOCK" || code === "ER_LOCK_WAIT_TIMEOUT" ||
    errno === 1213 || errno === 1205 ||
    /deadlock found|lock wait timeout/i.test(msg);
}
const couponRule = (c: Row): CouponRule => ({
  code: String(c.code), type: c.type === "fixed" ? "fixed" : "percent", value: Number(c.value),
  minSubtotal: Number(c.min_subtotal), maxDiscount: c.max_discount === null ? null : Number(c.max_discount),
  active: Boolean(c.active), startsAt: c.starts_at ? new Date(String(c.starts_at)) : null,
  endsAt: c.ends_at ? new Date(String(c.ends_at)) : null,
  usageLimit: c.usage_limit === null ? null : Number(c.usage_limit), usedCount: Number(c.used_count),
});

export async function placeOrder(
  input: CheckoutInput, ip: string | null, userId: string | null, userAgent?: string | null,
  manual?: ManualOrderOptions,
): Promise<PlaceOrderResult> {
  if (manual && !isManualOrderSource(manual.source))
    return { ok: false, error: "Please select where this order came from", status: 400 };
  const db = getDb();
  const config = await loadStoreConfig();
  const phone = normalizePhone(input.phone ?? "");
  if (!input.name?.trim()) return { ok: false, error: "Please enter your name", status: 400 };
  if (!isValidBdPhone(input.phone ?? "")) return { ok: false, error: "Please enter a valid mobile number", status: 400 };
  if (!input.addressLine?.trim()) return { ok: false, error: "Please enter your address", status: 400 };
  if (!input.items?.length) return { ok: false, error: "Your bag is empty", status: 400 };
  if (input.paymentMethod !== "cod" && input.paymentMethod !== "manual")
    return { ok: false, error: "Please select a payment method", status: 400 };
  if (!Array.isArray(input.items) || input.items.length > 50 ||
      input.items.some((i) => !i?.variantId || qtyError(i.qty)))
    return { ok: false, error: input.items?.some((i) => qtyError(i?.qty)) ?? false
      ? "Quantity must be between 1 and 99 per item" : "Invalid bag contents", status: 400 };
  if (input.name.length > 120 || input.addressLine.length > 500)
    return { ok: false, error: "Please shorten your name/address", status: 400 };
  if (input.idempotencyKey !== undefined && !isValidIdempotencyKey(input.idempotencyKey))
    return { ok: false, error: "Invalid checkout session — please reload and try again", status: 400 };

  // Idempotent replay: same key + SAME payload returns the existing order
  // (network retry / double tab), never a duplicate. Same key with a
  // different payload (hash mismatch) is a 409, never a silent replay of
  // an order the customer no longer intends. The payload hash is stored
  // alongside attribution (stripped before any bridge send); legacy
  // orders without it fall back to comparing the stored snapshot.
  const shipForCanon = config.shipping;
  const canonDistrict = input.district?.trim()
    ? normalizeDistrictName(shipForCanon, input.district, DISTRICTS) ?? input.district.trim()
    : null;
  const incomingCanonical = (manualDiscount: number, deliveryOverride: number | null) =>
    canonicalOrderPayload({
      name: input.name, phone, email: input.email ?? null,
      district: canonDistrict,
      thana: canonDistrict && input.thana?.trim()
        ? canonicalThana(canonDistrict, input.thana) ?? input.thana.trim() : null,
      addressLine: input.addressLine,
      shippingOptionId: input.shippingOptionId
        ?? (manual && shipForCanon.mode === "options" ? shipForCanon.options[0]?.id ?? null : null),
      paymentMethod: input.paymentMethod,
      manualGatewayId: input.manualGatewayId ?? null,
      transactionId: input.transactionId ?? null,
      senderNumber: input.paymentMethod === "manual"
        ? normalizePhone(input.senderNumber ?? "") : null,
      couponCode: input.couponCode ?? null,
      items: input.items,
      source: manual?.source ?? "website",
      note: manual?.note?.trim().slice(0, 2000) || null,
      manualDiscount, deliveryOverride,
    });
  const payloadHash = (canonical: string) =>
    createHash("sha256").update(canonical).digest("hex");
  const idempotencyHash = input.idempotencyKey
    ? payloadHash(incomingCanonical(manual?.manualDiscount ?? 0, manual?.deliveryOverride ?? null))
    : null;
  const replayOrConflict = async (existing: Row): Promise<PlaceOrderResult> => {
    const conflict: PlaceOrderResult = { ok: false, status: 409,
      error: "This checkout session was already used for a different order. Please reload and try again." };
    if (String(existing.phone) !== phone) return conflict;
    const storedAttr = typeof existing.attribution === "string"
      ? JSON.parse(existing.attribution || "{}") as Record<string, unknown>
      : (existing.attribution ?? {}) as Record<string, unknown>;
    const storedHash = typeof storedAttr._idem_hash === "string" ? storedAttr._idem_hash : null;
    if (storedHash) {
      return storedHash === idempotencyHash
        ? { ok: true, number: String(existing.number), total: Number(existing.total), replayed: true }
        : conflict;
    }
    // Legacy snapshot comparison (no stored hash).
    const items = rowsOf(await db.execute(
      sql`SELECT variant_id, qty FROM order_items WHERE order_id = ${Number(existing.id)}`));
    const couponPart = Number(existing.discount ?? 0) - Number(existing.manual_discount ?? 0);
    const expectedManual = Math.min(manual?.manualDiscount ?? 0,
      Math.max(0, Number(existing.subtotal ?? 0) - couponPart));
    const storedCanonical = canonicalOrderPayload({
      name: String(existing.customer_name), phone: String(existing.phone),
      email: existing.email ? String(existing.email) : null,
      district: existing.district ? String(existing.district) : null,
      thana: existing.thana ? String(existing.thana) : null,
      addressLine: String(existing.address_line),
      shippingOptionId: existing.shipping_option ? String(existing.shipping_option) : null,
      paymentMethod: String(existing.payment_method),
      manualGatewayId: existing.manual_gateway_id ? String(existing.manual_gateway_id) : null,
      transactionId: existing.transaction_id ? String(existing.transaction_id) : null,
      senderNumber: existing.sender_number ? String(existing.sender_number) : null,
      couponCode: existing.coupon_code ? String(existing.coupon_code) : null,
      items: items.map((i) => ({ variantId: String(i.variant_id), qty: Number(i.qty) })),
      source: existing.source ? String(existing.source) : "website",
      note: existing.note ? String(existing.note) : null,
      manualDiscount: Number(existing.manual_discount ?? 0),
      deliveryOverride: manual?.deliveryOverride != null
        ? Number(existing.delivery_charge ?? 0) : null,
    });
    return payloadHash(storedCanonical) ===
        payloadHash(incomingCanonical(expectedManual, manual?.deliveryOverride ?? null))
      ? { ok: true, number: String(existing.number), total: Number(existing.total), replayed: true }
      : conflict;
  };
  if (input.idempotencyKey) {
    const existing = rowsOf(await db.execute(
      sql`SELECT * FROM orders WHERE idempotency_key = ${input.idempotencyKey} LIMIT 1`))[0];
    if (existing) return replayOrConflict(existing);
  }

  const ship = config.shipping;
  // Manual orders always carry a district (delivery charge + courier need
  // it) even when the storefront makes it optional; COD stays available
  // to staff even when hidden from the storefront.
  if ((manual || (ship.districtEnabled && ship.districtRequired)) && !input.district)
    return { ok: false, error: "Please select a district", status: 400 };
  if (!manual && ship.thanaEnabled && ship.thanaRequired && input.district && !input.thana)
    return { ok: false, error: "Please select a thana/upazila", status: 400 };
  if (!manual && input.paymentMethod === "cod" && !config.codEnabled)
    return { ok: false, error: "Cash on delivery is not available", status: 400 };

  // Blocked phone / IP check (EcoMate parity: contact-check before checkout)
  // Manual: blocked is a warning the admin can confirm past (the customer
  // is on the phone with staff); unconfirmed returns code "blocked" so the
  // form can ask. Storefront stays a hard block.
  if (!manual?.allowBlocked) {
    const blocked = rowsOf(await db.execute(sql`SELECT id FROM blocked_contacts WHERE phone = ${phone} OR phone = ${input.phone} ${!manual && ip ? sql`OR ip = ${ip}` : sql``} LIMIT 1`));
    if (blocked.length)
      return { ok: false, code: "blocked", status: 403,
        error: manual ? "This phone number is on the blocked list." : "This order cannot be placed. Please contact the store." };
    if (config.ecomateConnected) {
      const { ecomateContactCheck } = await import("@/bridge/outbound");
      const check = await ecomateContactCheck(phone, manual ? null : ip);
      if (check.blocked)
        return { ok: false, code: "blocked", status: 403,
          error: manual ? "EcoMate reports this phone number as blocked." : "This order cannot be placed. Please contact the store." };
    }
  }

  // Resolve variants from DB — never trust client prices.
  const variantIds = [...new Set(input.items.map((i) => i.variantId))];
  const variantRows = rowsOf(await db.execute(sql`
    SELECT v.id, v.product_id, v.sku, v.size, v.colour, v.price, v.stock_qty, v.stock_status, v.stock_tracked, p.name
    FROM variants v JOIN products p ON p.id = v.product_id
    WHERE v.id IN (${sql.join(variantIds.map((i) => sql`${i}`), sql`, `)}) AND p.status='published'`));
  const variants = new Map(variantRows.map((v) => [String(v.id), v]));
  let subtotal = 0;
  const lines: { v: Row; qty: number }[] = [];
  const aggregated = new Map<string, number>();
  for (const i of input.items) aggregated.set(i.variantId, (aggregated.get(i.variantId) ?? 0) + i.qty);
  for (const [variantId, qty] of aggregated) {
    const v = variants.get(variantId);
    if (!v) return { ok: false, error: "An item in your bag is no longer available", status: 409 };
    const qErr = qtyError(qty);
    if (qErr) return { ok: false, error: qErr, status: 400 };
    // Tracked (local) stock must cover qty; untracked EcoMate status-only
    // stock sells while in_stock and is reconciled by EcoMate.
    const tracked = Boolean(v.stock_tracked);
    if (String(v.stock_status) !== "in_stock" || (tracked && Number(v.stock_qty) < qty))
      return { ok: false, error: `${String(v.name)} is out of stock`, status: 409 };
    // Zero-price variants never sell (unset price / bad sync), free is a bug.
    if (!Number.isInteger(Number(v.price)) || Number(v.price) <= 0)
      return { ok: false, error: `${String(v.name)} cannot be ordered yet — its price is not set. Please contact the store.`, status: 409 };
    subtotal += Number(v.price) * qty;
    lines.push({ v, qty });
  }
  if (subtotal > MAX_POISHA) return { ok: false, error: "Order total is too large — please contact the store", status: 400 };

  // Coupon (pre-check; re-validated under lock inside the transaction)
  let couponCode: string | null = null;
  if (input.couponCode?.trim()) {
    const c = rowsOf(await db.execute(
      sql`SELECT * FROM coupons WHERE code = ${input.couponCode.trim().toUpperCase()} LIMIT 1`))[0];
    if (!c) return { ok: false, error: "Coupon not found", status: 400 };
    const res = couponDiscount(couponRule(c), subtotal);
    if (!res.ok) return { ok: false, error: res.reason, status: 400 };
    couponCode = String(c.code);
  }

  // Manual gateway validation: sender required, txn id unique per gateway.
  let gatewayName: string | null = null;
  const transactionId = input.paymentMethod === "manual" ? normalizeTransactionId(input.transactionId) : null;
  const senderNumber = input.paymentMethod === "manual" ? normalizePhone(input.senderNumber ?? "") : null;
  if (input.paymentMethod === "manual") {
    if (!input.manualGatewayId || !transactionId)
      return { ok: false, error: "Please select a payment method and enter the transaction ID", status: 400 };
    if (!input.senderNumber?.trim() || !isValidBdPhone(input.senderNumber))
      return { ok: false, error: "Please enter the mobile number you sent the payment from", status: 400 };
    const g = rowsOf(await db.execute(
      sql`SELECT name, account_number, is_demo FROM manual_gateways
          WHERE id = ${input.manualGatewayId} AND enabled = 1 AND is_demo = 0 LIMIT 1`))[0];
    // Demo placeholder gateways (01XXXXXXXXX) must never take real money,
    // even if an old seed left one enabled.
    if (!g || isFakeGatewayAccount(String(g.account_number ?? "")))
      return { ok: false, error: "Selected payment method is not available", status: 400 };
    gatewayName = String(g.name);
    const dup = rowsOf(await db.execute(
      sql`SELECT id FROM orders WHERE manual_gateway_id = ${input.manualGatewayId} AND transaction_id = ${transactionId} LIMIT 1`));
    if (dup.length)
      return { ok: false, error: "This transaction ID has already been used for another order. Please check and try again.", status: 409 };
  }

  // Shipping: strict option/district (casing normalized), thana validated
  // against the district list when one is known. Charge is finalized inside
  // the tx after the coupon re-validation, since free-delivery uses
  // subtotal - discount.
  const shippingOptionId = input.shippingOptionId
    ?? (manual && ship.mode === "options" ? ship.options[0]?.id : undefined);
  const shipCheck = shippingChargeStrict(ship, {
    subtotal, optionId: shippingOptionId, district: input.district, knownDistricts: DISTRICTS,
  });
  if (!shipCheck.ok) return { ok: false, error: shipCheck.error, status: 400 };
  const district = shipCheck.district ?? (input.district?.trim() || null);
  const thana = district && input.thana?.trim() ? canonicalThana(district, input.thana) : null;
  if (district && input.thana?.trim() && !thana)
    return { ok: false, error: "Please select a valid thana/upazila for your district", status: 400 };

  const now = new Date();
  let finalTotal = 0;
  let manualDiscountApplied = 0;
  let number = "";
  // Human number 261212-0001: daily sequence allocated atomically inside
  // the transaction (counter row lock serialises concurrent orders, and a
  // rolled-back order rolls its sequence back too). Guest lookup still
  // requires the phone + rate limits, so a predictable number is safe.
  const dayKey = orderDayKey(now);
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      await db.transaction(async (tx) => {
        // Fail fast on row-lock contention instead of hanging ~50s
        // (InnoDB default) until the host returns a bare 500.
        await tx.execute(sql`SET SESSION innodb_lock_wait_timeout = 5`).catch(() => {});
        await tx.execute(sql`INSERT INTO order_number_counters (day, seq) VALUES (${dayKey}, 1)
          ON DUPLICATE KEY UPDATE seq = seq + 1`);
        const counter = rowsOf(await tx.execute(
          sql`SELECT seq FROM order_number_counters WHERE day = ${dayKey} LIMIT 1 FOR UPDATE`))[0];
        number = formatOrderNumber(config.orderPrefix, dayKey, Number(counter?.seq ?? 1));
        // Coupon re-validation under row lock: expiry/active/min/usage and
        // the discount itself are recomputed at claim time.
        let discount = 0;
        if (couponCode) {
          const c = rowsOf(await tx.execute(
            sql`SELECT * FROM coupons WHERE code = ${couponCode} LIMIT 1 FOR UPDATE`))[0];
          if (!c) throw new Error("COUPON_GONE");
          const res = couponDiscount(couponRule(c), subtotal);
          if (!res.ok) throw new Error(`COUPON_INVALID:${res.reason}`);
          discount = res.discount;
          const [claim] = await tx.execute(sql`UPDATE coupons SET used_count = used_count + 1
            WHERE code = ${couponCode} AND (usage_limit IS NULL OR used_count < usage_limit)`);
          if ((claim as unknown as { affectedRows: number }).affectedRows === 0)
            throw new Error("COUPON_EXHAUSTED");
        }
        const deliveryRes = shippingChargeStrict(ship, {
          subtotal: subtotal - discount, optionId: shippingOptionId,
          district: district ?? undefined, knownDistricts: DISTRICTS,
        });
        if (!deliveryRes.ok) throw new Error(`SHIPPING:${deliveryRes.error}`);
        // Manual discount stacks with the coupon (capped at subtotal) and
        // the delivery override replaces the auto charge — same pure rule
        // the admin form previewed with.
        const totals = manualOrderTotals({
          subtotal, couponDiscount: discount,
          manualDiscount: manual?.manualDiscount ?? 0,
          autoDelivery: deliveryRes.charge,
          deliveryOverride: manual?.deliveryOverride ?? null,
        });
        if (!totals.ok) throw new Error(`MANUAL_TOTALS:${totals.error}`);
        discount = totals.discount;
        manualDiscountApplied = totals.manualDiscount;
        const delivery = totals.delivery;
        finalTotal = totals.total;

        const [res] = await tx.execute(sql`
          INSERT INTO orders (number,user_id,customer_name,phone,email,district,thana,address_line,status,
            payment_method,payment_status,manual_gateway_id,manual_gateway_name,transaction_id,sender_number,
            subtotal,discount,delivery_charge,total,coupon_code,shipping_mode,shipping_option,ip_address,
            attribution,sync_state,idempotency_key,user_agent,purchase_owner,note,source,manual_discount,created_by,created_at,updated_at)
          VALUES (${number},${userId},${input.name.trim()},${phone},${input.email ?? null},${district},${thana},
            ${input.addressLine.trim()},'pending',${input.paymentMethod},
            ${input.paymentMethod === "manual" ? "pending_verification" : "unpaid"},
            ${input.manualGatewayId ?? null},${gatewayName},${transactionId},${senderNumber},
            ${subtotal},${discount},${delivery},${finalTotal},${couponCode},${ship.mode},${shippingOptionId ?? null},
            ${ip},${input.attribution || idempotencyHash
              ? JSON.stringify({ ...pickAttribution(input.attribution ?? {}),
                  ...(idempotencyHash ? { _idem_hash: idempotencyHash } : {}) })
              : null},
            ${config.ecomateConnected ? "pending" : "local"},
            ${input.idempotencyKey ?? null},${userAgent?.slice(0, 512) ?? null},
            ${config.ecomateConnected ? "ecomate" : "starter"},
            ${manual?.note?.trim().slice(0, 2000) || null},${manual?.source ?? "website"},
            ${manualDiscountApplied},${manual?.createdBy ?? null},${now},${now})`);
        const orderId = Number((res as unknown as { insertId: number }).insertId);
        const productIds = new Set<string>();
        for (const { v, qty } of lines) {
          await tx.execute(sql`INSERT INTO order_items (order_id,product_id,variant_id,name,sku,size,colour,price,qty)
            VALUES (${orderId},${String(v.product_id)},${String(v.id)},${String(v.name)},${String(v.sku)},
            ${v.size ? String(v.size) : null},${v.colour ? String(v.colour) : null},${Number(v.price)},${qty})`);
          // Atomic claim for tracked stock; untracked sells on status only.
          const [dec] = await tx.execute(sql`UPDATE variants
            SET stock_status = IF(stock_tracked = 1 AND stock_qty - ${qty} <= 0, 'out_of_stock', stock_status),
                stock_qty = IF(stock_tracked = 1, stock_qty - ${qty}, stock_qty)
            WHERE id = ${String(v.id)} AND stock_status = 'in_stock'
              AND (stock_tracked = 0 OR stock_qty >= ${qty})`);
          if ((dec as unknown as { affectedRows: number }).affectedRows === 0)
            throw new Error(`OUT_OF_STOCK:${String(v.name)}`);
          await tx.execute(sql`UPDATE products SET sold_count = sold_count + ${qty}
            WHERE id = ${String(v.product_id)}`);
          productIds.add(String(v.product_id));
        }
        for (const pid of productIds) await refreshProductDenorm(pid, tx);
        await tx.execute(sql`INSERT INTO customers (id,user_id,name,phone,email,created_at,updated_at)
          VALUES (UUID(),${userId},${input.name.trim()},${phone},${input.email ?? null},${now},${now})
          ON DUPLICATE KEY UPDATE name = VALUES(name), user_id = COALESCE(user_id, VALUES(user_id)),
            is_demo = 0, updated_at = VALUES(updated_at)`);
        // Real use clears is_demo: a demo product/coupon a real customer
        // just bought must survive demo removal (order items reference it).
        for (const pid of productIds)
          await tx.execute(sql`UPDATE products SET is_demo = 0 WHERE id = ${pid} AND is_demo = 1`);
        if (couponCode)
          await tx.execute(sql`UPDATE coupons SET is_demo = 0 WHERE code = ${couponCode} AND is_demo = 1`);
        if (config.ecomateConnected) {
          await tx.execute(sql`INSERT INTO outbox (type,payload,status,attempts,delivery_id,next_attempt_at,created_at,updated_at)
            VALUES ('order.created',${JSON.stringify({ number })},'pending',0,${randomUUID()},${now},${now},${now})`);
        }
      });
      break;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if ((isDup(e, "number") || isDup(e, number.toLowerCase())) && attempt < 3) continue;
      if (isRetryableDbError(e) && attempt < 3) {
        await new Promise((r) => setTimeout(r, 150 * (attempt + 1)));
        continue;
      }
      if (isDup(e, "idempotency") && input.idempotencyKey) {
        const existing = rowsOf(await db.execute(
          sql`SELECT * FROM orders WHERE idempotency_key = ${input.idempotencyKey} LIMIT 1`))[0];
        if (existing) return replayOrConflict(existing);
        return { ok: false, error: "This checkout session was already used. Please reload and try again.", status: 409 };
      }
      if (isDup(e, "gateway_txn") || isDup(e, "transaction"))
        return { ok: false, error: "This transaction ID has already been used for another order. Please check and try again.", status: 409 };
      if (msg.startsWith("OUT_OF_STOCK:"))
        return { ok: false, error: `${msg.slice("OUT_OF_STOCK:".length)} is out of stock`, status: 409 };
      if (msg === "COUPON_EXHAUSTED" || msg === "COUPON_GONE")
        return { ok: false, error: "This coupon is no longer available", status: 409 };
      if (msg.startsWith("COUPON_INVALID:"))
        return { ok: false, error: msg.slice("COUPON_INVALID:".length), status: 400 };
      if (msg.startsWith("SHIPPING:"))
        return { ok: false, error: msg.slice("SHIPPING:".length), status: 400 };
      if (msg.startsWith("MANUAL_TOTALS:"))
        return { ok: false, error: msg.slice("MANUAL_TOTALS:".length), status: 400 };
      if (msg === "TOTAL_RANGE")
        return { ok: false, error: "Order total is too large — please contact the store", status: 400 };
      throw e;
    }
  }

  // Lead conversion: flip locally and tell EcoMate (versioned checkout.lead
  // with status=converted) so its incomplete order does not stay open.
  try {
    const leads = rowsOf(await db.execute(
      sql`SELECT id FROM checkout_leads WHERE phone = ${phone} AND status IN ('open','synced')`));
    if (leads.length) {
      await db.execute(sql`UPDATE checkout_leads SET status='converted', updated_at=${new Date()}
        WHERE phone=${phone} AND status IN ('open','synced')`);
      if (config.ecomateConnected) {
        const { enqueueCheckoutLead } = await import("@/bridge/outbound");
        for (const lead of leads) await enqueueCheckoutLead(String(lead.id), true).catch(() => false);
      }
    }
  } catch { /* conversion signal is best-effort; order itself is placed */ }
  if (config.ecomateConnected) {
    const { drainOutbox } = await import("@/bridge/outbound");
    drainOutbox().catch(() => {}); // immediate attempt; cron retries on failure
  }
  return { ok: true, number, total: finalTotal };
}
