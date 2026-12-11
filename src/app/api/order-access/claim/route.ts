import { getOrderByNumber } from "@/server/orders/queries";
import {
  orderAccessCookieName, orderAccessTokenExpiry, verifyOrderAccessToken,
} from "@/server/orders/order-access";
export const dynamic = "force-dynamic";
/**
 * One-time token exchange: verify the expiring signed token, set it as
 * an httpOnly cookie scoped to this order's page, and redirect to the
 * CLEAN /order/<number> URL. The token therefore never appears in a
 * page URL that tracking pixels, history or referers can read; the
 * cookie dies with the token's expiry.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const number = (url.searchParams.get("number") ?? "").trim().slice(0, 32);
  const token = url.searchParams.get("t") ?? "";
  const order = number ? await getOrderByNumber(number).catch(() => null) : null;
  if (!order || !verifyOrderAccessToken(order.number, order.phone, token))
    return Response.redirect(new URL("/orders?error=not-found", req.url), 303);
  const exp = orderAccessTokenExpiry(token)!;
  const maxAge = Math.max(0, exp - Math.floor(Date.now() / 1000));
  const secure = url.protocol === "https:" ? "; Secure" : "";
  const res = Response.redirect(
    new URL(`/order/${encodeURIComponent(order.number)}`, req.url), 303);
  res.headers.append("set-cookie",
    `${orderAccessCookieName(order.number)}=${encodeURIComponent(token)}; ` +
    `Path=/order/${encodeURIComponent(order.number)}; Max-Age=${maxAge}; ` +
    `HttpOnly; SameSite=Lax${secure}`);
  res.headers.set("referrer-policy", "no-referrer");
  return res;
}
