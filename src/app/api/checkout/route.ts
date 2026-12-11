import { rateLimit, clientIp, tooManyRequests } from "@/server/rate-limit";
import { placeOrder, type CheckoutInput } from "@/server/orders/place-order";
import { getSession } from "@/server/auth/session";
import { createOrderAccessToken } from "@/server/orders/order-access";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  if (!rateLimit("checkout", clientIp(req), 10, 60_000)) return tooManyRequests();
  let body: CheckoutInput;
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid request" }, { status: 400 }); }
  const ip = clientIp(req);
  const session = await getSession().catch(() => null);
  try {
    const result = await placeOrder(body, ip, session?.user?.id ?? null, req.headers.get("user-agent"));
    if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
    return Response.json({ number: result.number, total: result.total, accessToken: createOrderAccessToken(result.number, body.phone) });
  } catch (e) {
    console.error("checkout failed", e);
    return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
