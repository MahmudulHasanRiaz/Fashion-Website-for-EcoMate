import { rateLimit, clientIp, tooManyRequests } from "@/server/rate-limit";
import { sql } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/server/db";
import { couponDiscount } from "@/commerce/coupon";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  if (!rateLimit("coupon", clientIp(req), 20, 60_000)) return tooManyRequests();
  const { code, subtotal } = await req.json().catch(() => ({}));
  if (!code || typeof subtotal !== "number" || !isDbConfigured())
    return Response.json({ error: "Invalid coupon" }, { status: 400 });
  const [rows] = await getDb().execute(sql`SELECT * FROM coupons WHERE code = ${String(code).trim().toUpperCase()} LIMIT 1`);
  const c = (rows as unknown as Record<string, unknown>[])[0];
  if (!c) return Response.json({ error: "Invalid coupon" }, { status: 400 });
  const res = couponDiscount({
    code: String(c.code), type: c.type === "fixed" ? "fixed" : "percent", value: Number(c.value),
    minSubtotal: Number(c.min_subtotal), maxDiscount: c.max_discount === null ? null : Number(c.max_discount),
    active: Boolean(c.active), startsAt: c.starts_at ? new Date(String(c.starts_at)) : null,
    endsAt: c.ends_at ? new Date(String(c.ends_at)) : null,
    usageLimit: c.usage_limit === null ? null : Number(c.usage_limit), usedCount: Number(c.used_count),
  }, subtotal);
  if (!res.ok) return Response.json({ error: res.reason }, { status: 400 });
  return Response.json({ discount: res.discount });
}
