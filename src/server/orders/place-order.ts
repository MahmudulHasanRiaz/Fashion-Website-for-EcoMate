import { sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { loadStoreConfig } from "@/server/settings/load";
import { shippingCharge } from "@/commerce/shipping";
import { couponDiscount, type CouponRule } from "@/commerce/coupon";
import { isValidBdPhone, normalizePhone } from "@/lib/phone";
import { pickAttribution } from "@/bridge/tracking";

export { normalizePhone };

export interface CheckoutInput {
  name: string; phone: string; email?: string;
  district?: string; thana?: string; addressLine: string;
  shippingOptionId?: string;
  paymentMethod: "cod" | "manual";
  manualGatewayId?: string; transactionId?: string; senderNumber?: string;
  couponCode?: string;
  items: { variantId: string; qty: number }[];
  attribution?: Record<string, string>;
}
export type PlaceOrderResult =
  | { ok: true; number: string; total: number }
  | { ok: false; error: string; status: number };


export async function placeOrder(input: CheckoutInput, ip: string | null, userId: string | null): Promise<PlaceOrderResult> {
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
      input.items.some((i) => !i?.variantId || !Number.isFinite(i.qty)))
    return { ok: false, error: "Invalid bag contents", status: 400 };
  if (input.name.length > 120 || input.addressLine.length > 500)
    return { ok: false, error: "Please shorten your name/address", status: 400 };
  const ship = config.shipping;
  if (ship.districtEnabled && ship.districtRequired && !input.district)
    return { ok: false, error: "Please select a district", status: 400 };
  if (ship.thanaEnabled && ship.thanaRequired && input.district && !input.thana)
    return { ok: false, error: "Please select a thana/upazila", status: 400 };
  if (input.paymentMethod === "cod" && !config.codEnabled)
    return { ok: false, error: "Cash on delivery is not available", status: 400 };

  // Blocked phone / IP check (EcoMate parity: contact-check before checkout)
  const [blocked] = await db.execute(sql`SELECT id FROM blocked_contacts WHERE phone = ${phone} OR phone = ${input.phone} ${ip ? sql`OR ip = ${ip}` : sql``} LIMIT 1`);
  if ((blocked as unknown as unknown[]).length)
    return { ok: false, error: "This order cannot be placed. Please contact the store.", status: 403 };
  if (config.ecomateConnected) {
    const { ecomateContactCheck } = await import("@/bridge/outbound");
    const check = await ecomateContactCheck(phone, ip);
    if (check.blocked) return { ok: false, error: "This order cannot be placed. Please contact the store.", status: 403 };
  }

  // Resolve variants from DB — never trust client prices.
  const variantIds = [...new Set(input.items.map((i) => i.variantId))];
  const [variantRows] = await db.execute(sql`
    SELECT v.id, v.product_id, v.sku, v.size, v.colour, v.price, v.stock_qty, v.stock_status, p.name
    FROM variants v JOIN products p ON p.id = v.product_id
    WHERE v.id IN (${sql.join(variantIds.map((i) => sql`${i}`), sql`, `)}) AND p.status='published'`);
  const variants = new Map((variantRows as unknown as Record<string, unknown>[]).map((v) => [String(v.id), v]));
  let subtotal = 0;
  const lines: { v: Record<string, unknown>; qty: number }[] = [];
  const aggregated = new Map<string, number>();
  for (const i of input.items) aggregated.set(i.variantId, (aggregated.get(i.variantId) ?? 0) + i.qty);
  for (const item of [...aggregated].map(([variantId, qty]) => ({ variantId, qty }))) {
    const v = variants.get(item.variantId);
    if (!v) return { ok: false, error: "An item in your bag is no longer available", status: 409 };
    const qty = Math.max(1, Math.min(99, Math.floor(item.qty)));
    // In-stock status = sellable (EcoMate-synced variants carry qty 0).
    // Tracked stock (qty > 0) must still cover the order quantity.
    const trackedQty = Number(v.stock_qty);
    if (String(v.stock_status) !== "in_stock" || (trackedQty > 0 && trackedQty < qty))
      return { ok: false, error: `${String(v.name)} is out of stock`, status: 409 };
    subtotal += Number(v.price) * qty;
    lines.push({ v, qty });
  }

  // Coupon
  let discount = 0; let couponCode: string | null = null;
  if (input.couponCode?.trim()) {
    const [cRows] = await db.execute(sql`SELECT * FROM coupons WHERE code = ${input.couponCode.trim().toUpperCase()} LIMIT 1`);
    const c = (cRows as unknown as Record<string, unknown>[])[0];
    if (!c) return { ok: false, error: "Coupon not found", status: 400 };
    const rule: CouponRule = {
      code: String(c.code), type: c.type === "fixed" ? "fixed" : "percent", value: Number(c.value),
      minSubtotal: Number(c.min_subtotal), maxDiscount: c.max_discount === null ? null : Number(c.max_discount),
      active: Boolean(c.active), startsAt: c.starts_at ? new Date(String(c.starts_at)) : null,
      endsAt: c.ends_at ? new Date(String(c.ends_at)) : null,
      usageLimit: c.usage_limit === null ? null : Number(c.usage_limit), usedCount: Number(c.used_count),
    };
    const res = couponDiscount(rule, subtotal);
    if (!res.ok) return { ok: false, error: res.reason, status: 400 };
    discount = res.discount; couponCode = rule.code;
  }

  // Manual gateway validation
  let gatewayName: string | null = null;
  if (input.paymentMethod === "manual") {
    if (!input.manualGatewayId || !input.transactionId?.trim())
      return { ok: false, error: "Please select a payment method and enter the transaction ID", status: 400 };
    const [gRows] = await db.execute(sql`SELECT name FROM manual_gateways WHERE id = ${input.manualGatewayId} AND enabled = 1 LIMIT 1`);
    const g = (gRows as unknown as Record<string, unknown>[])[0];
    if (!g) return { ok: false, error: "Selected payment method is not available", status: 400 };
    gatewayName = String(g.name);
  }

  const delivery = shippingCharge(ship, { subtotal: subtotal - discount, optionId: input.shippingOptionId, district: input.district });
  const total = subtotal - discount + delivery;
  const now = new Date();
  const number = `FS-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  try {
  await db.transaction(async (tx) => {
    const [res] = await tx.execute(sql`
      INSERT INTO orders (number,user_id,customer_name,phone,email,district,thana,address_line,status,
        payment_method,payment_status,manual_gateway_id,manual_gateway_name,transaction_id,sender_number,
        subtotal,discount,delivery_charge,total,coupon_code,shipping_mode,shipping_option,ip_address,attribution,sync_state,created_at,updated_at)
      VALUES (${number},${userId},${input.name.trim()},${phone},${input.email ?? null},${input.district ?? null},${input.thana ?? null},
        ${input.addressLine.trim()},'pending',${input.paymentMethod},
        ${input.paymentMethod === "manual" ? "pending_verification" : "unpaid"},
        ${input.manualGatewayId ?? null},${gatewayName},${input.transactionId ?? null},${input.senderNumber ?? null},
        ${subtotal},${discount},${delivery},${total},${couponCode},${ship.mode},${input.shippingOptionId ?? null},
        ${ip},${input.attribution ? JSON.stringify(pickAttribution(input.attribution)) : null},
        ${config.ecomateConnected ? "pending" : "local"},${now},${now})`);
    const orderId = Number((res as unknown as { insertId: number }).insertId);
    for (const { v, qty } of lines) {
      await tx.execute(sql`INSERT INTO order_items (order_id,product_id,variant_id,name,sku,size,colour,price,qty)
        VALUES (${orderId},${String(v.product_id)},${String(v.id)},${String(v.name)},${String(v.sku)},
        ${v.size ? String(v.size) : null},${v.colour ? String(v.colour) : null},${Number(v.price)},${qty})`);
      // Atomic claim: tracked stock decrements (and flips out of stock at
      // zero); untracked/synced stock (qty 0, in stock) sells without a
      // quantity check and is left untouched for EcoMate to reconcile.
      const [dec] = await tx.execute(sql`UPDATE variants
        SET stock_status = IF(stock_qty > 0 AND stock_qty - ${qty} <= 0, 'out_of_stock', stock_status),
            stock_qty = IF(stock_qty > 0, stock_qty - ${qty}, stock_qty)
        WHERE id = ${String(v.id)} AND stock_status = 'in_stock'
          AND (stock_qty = 0 OR stock_qty >= ${qty})`);
      if ((dec as unknown as { affectedRows: number }).affectedRows === 0)
        throw new Error(`OUT_OF_STOCK:${String(v.name)}`);
      await tx.execute(sql`UPDATE products p SET sold_count = sold_count + ${qty},
        in_stock = EXISTS(SELECT 1 FROM variants WHERE product_id = p.id AND stock_status = 'in_stock')
        WHERE p.id = ${String(v.product_id)}`);
    }
    if (couponCode) {
      const [claim] = await tx.execute(sql`UPDATE coupons SET used_count = used_count + 1
        WHERE code = ${couponCode} AND (usage_limit IS NULL OR used_count < usage_limit)`);
      if ((claim as unknown as { affectedRows: number }).affectedRows === 0)
        throw new Error("COUPON_EXHAUSTED");
    }
    // Upsert customer by phone
    await tx.execute(sql`INSERT INTO customers (id,user_id,name,phone,email,created_at,updated_at)
      VALUES (UUID(),${userId},${input.name.trim()},${phone},${input.email ?? null},${now},${now})
      ON DUPLICATE KEY UPDATE name = VALUES(name), user_id = COALESCE(user_id, VALUES(user_id)), updated_at = VALUES(updated_at)`);
    if (config.ecomateConnected) {
      await tx.execute(sql`INSERT INTO outbox (type,payload,status,attempts,next_attempt_at,created_at,updated_at)
        VALUES ('order.created',${JSON.stringify({ number })},'pending',0,${now},${now},${now})`);
    }
  });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (msg.startsWith("OUT_OF_STOCK:"))
      return { ok: false, error: `${msg.slice("OUT_OF_STOCK:".length)} is out of stock`, status: 409 };
    if (msg === "COUPON_EXHAUSTED")
      return { ok: false, error: "This coupon has reached its usage limit", status: 409 };
    throw e;
  }
  await db.execute(sql`UPDATE checkout_leads SET status='converted', updated_at=${new Date()} WHERE phone=${phone} AND status IN ('open','synced')`).catch(() => {});
  if (config.ecomateConnected) {
    const { drainOutbox } = await import("@/bridge/outbound");
    drainOutbox().catch(() => {}); // immediate attempt; cron retries on failure
  }
  return { ok: true, number, total };
}
