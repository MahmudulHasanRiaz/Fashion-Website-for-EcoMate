import { getOrderByNumber } from "@/server/orders/queries";
import {
  orderAccessClaimResponse, seeOther, verifyOrderAccessToken,
} from "@/server/orders/order-access";
export const dynamic = "force-dynamic";
/**
 * One-time token exchange: verify the expiring signed token, set it as
 * an httpOnly cookie scoped to this order's page, and redirect to the
 * CLEAN /order/<number> URL. Any failure lands on /orders with a clear
 * error — never a bare 500 browser error page after checkout.
 */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const number = (url.searchParams.get("number") ?? "").trim().slice(0, 32);
    const token = url.searchParams.get("t") ?? "";
    const order = number ? await getOrderByNumber(number).catch(() => null) : null;
    if (!order || !verifyOrderAccessToken(order.number, order.phone, token))
      return seeOther("/orders?error=not-found");
    const secure = url.protocol === "https:" ||
      req.headers.get("x-forwarded-proto") === "https";
    return orderAccessClaimResponse(order.number, token, secure);
  } catch {
    return seeOther("/orders?error=not-found");
  }
}
