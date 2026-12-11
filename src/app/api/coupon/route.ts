import { rateLimitDb, clientIp, tooManyRequests } from "@/server/rate-limit";
import { sql } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/server/db";
import { couponDiscount } from "@/commerce/coupon";
import { BodyTooLargeError, bodyTooLarge, forbiddenOrigin, originAllowed, readJsonCapped } from "@/server/http";
export const dynamic = "force-dynamic";
/** Coupon preview. Generic failure for every invalid state (unknown /
 *  inactive / expired / below minimum / exhausted) so the endpoint is not
 *  an enumeration oracle (audit m6); checkout re-validates authoritatively. */
export async function POST(req: Request) {
  if (!originAllowed(req)) return forbiddenOrigin();
  if (!(await rateLimitDb("coupon", clientIp(req), 10, 60_000))) return tooManyRequests();
  let body: { code?: unknown; subtotal?: unknown };
  try { body = (await readJsonCapped(req)) ?? {}; }
  catch (e) { if (e instanceof BodyTooLargeError) return bodyTooLarge(); body = {}; }
  const { code, subtotal } = body;
  const invalid = () => Response.json(
    { error: "This coupon is not valid for this order" },
    { status: 400, headers: { "Cache-Control": "no-store" } });
  if (typeof code !== "string" || !code.trim() || code.length > 64 ||
      typeof subtotal !== "number" || !Number.isFinite(subtotal) || subtotal < 0 ||
      !isDbConfigured())
    return invalid();
  const [rows] = await getDb().execute(sql`SELECT * FROM coupons WHERE code = ${code.trim().toUpperCase()} LIMIT 1`);
  const c = (rows as unknown as Record<string, unknown>[])[0];
  if (!c) return invalid();
  const res = couponDiscount({
    code: String(c.code), type: c.type === "fixed" ? "fixed" : "percent", value: Number(c.value),
    minSubtotal: Number(c.min_subtotal), maxDiscount: c.max_discount === null ? null : Number(c.max_discount),
    active: Boolean(c.active), startsAt: c.starts_at ? new Date(String(c.starts_at)) : null,
    endsAt: c.ends_at ? new Date(String(c.ends_at)) : null,
    usageLimit: c.usage_limit === null ? null : Number(c.usage_limit), usedCount: Number(c.used_count),
  }, Math.min(subtotal, 100_000_000));
  if (!res.ok) return invalid();
  return Response.json({ discount: res.discount }, { headers: { "Cache-Control": "no-store" } });
}
