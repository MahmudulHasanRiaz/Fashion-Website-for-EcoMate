import { sql } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/server/db";
import { couponDiscount } from "@/commerce/coupon";
import { rateLimit, clientIp, tooManyRequests } from "@/server/rate-limit";
import { BodyTooLargeError, bodyTooLarge, forbiddenOrigin, originAllowed, readJsonCapped } from "@/server/http";
export const dynamic = "force-dynamic";
/** Server revalidation of cart lines + coupon: current price/availability
 *  and the discount for the CURRENT subtotal. Checkout page calls this on
 *  load and whenever the cart changes, so displayed totals never go stale. */
export async function POST(req: Request) {
  if (!originAllowed(req)) return forbiddenOrigin();
  if (!rateLimit("cart-validate", clientIp(req), 60, 60_000)) return tooManyRequests();
  let body: { items?: { variantId: string; qty: number }[]; couponCode?: string };
  try { body = (await readJsonCapped(req)) ?? {}; }
  catch (e) { if (e instanceof BodyTooLargeError) return bodyTooLarge(); body = {}; }
  const items = Array.isArray(body.items) ? body.items.slice(0, 50) : [];
  if (!items.length || !isDbConfigured()) return Response.json({ lines: [], subtotal: 0, discount: 0 });
  const ids = [...new Set(items.map((i) => String(i.variantId)))];
  const [rows] = await getDb().execute(sql`
    SELECT v.id, v.sku, v.price, v.stock_qty, v.stock_status, v.stock_tracked, p.name
    FROM variants v JOIN products p ON p.id = v.product_id
    WHERE v.id IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)}) AND p.status='published'`);
  const byId = new Map((rows as unknown as Record<string, unknown>[]).map((v) => [String(v.id), v]));
  let subtotal = 0;
  const lines = items.map((i) => {
    const v = byId.get(String(i.variantId));
    const qty = Math.max(1, Math.min(99, Math.floor(Number(i.qty) || 1)));
    if (!v) return { variantId: String(i.variantId), available: false, price: 0, qty };
    const available = String(v.stock_status) === "in_stock" &&
      (!v.stock_tracked || Number(v.stock_qty) >= qty);
    if (available) subtotal += Number(v.price) * qty;
    return { variantId: String(i.variantId), available, price: Number(v.price), sku: String(v.sku), name: String(v.name), qty };
  });
  let discount = 0; let couponError: string | null = null;
  if (body.couponCode?.trim()) {
    const [cRows] = await getDb().execute(
      sql`SELECT * FROM coupons WHERE code = ${body.couponCode.trim().toUpperCase()} LIMIT 1`);
    const c = (cRows as unknown as Record<string, unknown>[])[0];
    if (!c) couponError = "This coupon is not valid for this order";
    else {
      const res = couponDiscount({
        code: String(c.code), type: c.type === "fixed" ? "fixed" : "percent", value: Number(c.value),
        minSubtotal: Number(c.min_subtotal), maxDiscount: c.max_discount === null ? null : Number(c.max_discount),
        active: Boolean(c.active), startsAt: c.starts_at ? new Date(String(c.starts_at)) : null,
        endsAt: c.ends_at ? new Date(String(c.ends_at)) : null,
        usageLimit: c.usage_limit === null ? null : Number(c.usage_limit), usedCount: Number(c.used_count),
      }, subtotal);
      if (res.ok) discount = res.discount; else couponError = "This coupon is not valid for this order";
    }
  }
  return Response.json({ lines, subtotal, discount, couponError });
}
