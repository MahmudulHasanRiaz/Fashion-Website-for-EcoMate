import { rateLimitDb, clientIp, tooManyRequests } from "@/server/rate-limit";
import { getOrder } from "@/server/orders/queries";
import { createOrderAccessToken, orderAccessClaimPath } from "@/server/orders/order-access";
import { MAX_BODY_BYTES, bodyTooLarge, forbiddenOrigin, originAllowed } from "@/server/http";
import { normalizePhone } from "@/lib/phone";
export const dynamic = "force-dynamic";
/** Guest order tracking: number + phone via POST (never in the URL),
 *  then redirect to the order page with a signed opaque token.
 *  Rate-limited per IP and per phone (audit M1 brute-force guard). */
export async function POST(req: Request) {
  if (!originAllowed(req)) return forbiddenOrigin();
  if (Number(req.headers.get("content-length")) > MAX_BODY_BYTES) return bodyTooLarge();
  if (!(await rateLimitDb("order-lookup", clientIp(req), 10, 60_000))) return tooManyRequests();
  const form = await req.formData().catch(() => null);
  const number = String(form?.get("number") ?? "").trim().toUpperCase().slice(0, 32);
  const phone = String(form?.get("phone") ?? "").trim().slice(0, 32);
  if (phone && !(await rateLimitDb("order-lookup-phone", normalizePhone(phone), 10, 600_000)))
    return tooManyRequests();
  const order = number && phone ? await getOrder(number, phone).catch(() => null) : null;
  if (!order) {
    return Response.redirect(new URL("/orders?error=not-found", req.url), 303);
  }
  const token = createOrderAccessToken(order.number, order.phone);
  return Response.redirect(new URL(orderAccessClaimPath(order.number, token), req.url), 303);
}
