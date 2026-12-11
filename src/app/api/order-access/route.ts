import { rateLimit, clientIp, tooManyRequests } from "@/server/rate-limit";
import { getOrder } from "@/server/orders/queries";
import { createOrderAccessToken } from "@/server/orders/order-access";
export const dynamic = "force-dynamic";
/** Guest order tracking: number + phone via POST (never in the URL),
 *  then redirect to the order page with a signed opaque token. */
export async function POST(req: Request) {
  if (!rateLimit("order-lookup", clientIp(req), 10, 60_000)) return tooManyRequests();
  const form = await req.formData().catch(() => null);
  const number = String(form?.get("number") ?? "").trim().toUpperCase();
  const phone = String(form?.get("phone") ?? "").trim();
  const order = number && phone ? await getOrder(number, phone).catch(() => null) : null;
  if (!order) {
    return Response.redirect(new URL("/orders?error=not-found", req.url), 303);
  }
  const token = createOrderAccessToken(order.number, order.phone);
  return Response.redirect(new URL(`/order/${encodeURIComponent(order.number)}?t=${token}`, req.url), 303);
}
