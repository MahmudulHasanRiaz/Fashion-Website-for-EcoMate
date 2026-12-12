import { rateLimit, clientIp, tooManyRequests } from "@/server/rate-limit";
import { placeOrder, type CheckoutInput } from "@/server/orders/place-order";
import { getSession } from "@/server/auth/session";
import { createOrderAccessToken } from "@/server/orders/order-access";
import { BodyTooLargeError, bodyTooLarge, forbiddenOrigin, logEvent, newRequestId, originAllowed, readJsonCapped } from "@/server/http";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  if (!originAllowed(req)) return forbiddenOrigin();
  if (!rateLimit("checkout", clientIp(req), 10, 60_000)) return tooManyRequests();
  let body: CheckoutInput;
  try {
    const parsed = await readJsonCapped<CheckoutInput>(req);
    if (!parsed || typeof parsed !== "object") throw new Error("bad json");
    body = parsed;
  } catch (e) {
    if (e instanceof BodyTooLargeError) return bodyTooLarge();
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }
  const ip = clientIp(req);
  const session = await getSession().catch(() => null);
  try {
    const result = await placeOrder(body, ip, session?.user?.id ?? null, req.headers.get("user-agent"));
    if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
    return Response.json({ number: result.number, total: result.total, accessToken: createOrderAccessToken(result.number, body.phone) });
  } catch (e) {
    const requestId = newRequestId();
    const message = e instanceof Error ? e.message.slice(0, 300) : "unknown";
    const code = (e as { code?: string } | null)?.code ?? null;
    logEvent("error", "checkout.failed", { requestId, code: code ?? undefined, message });
    // Persist for staff visibility (health detail + admin): a checkout
    // failure must never be a bare, undiagnosable 500. Best-effort only.
    try {
      const { saveSetting } = await import("@/server/settings/load");
      await saveSetting("checkout_last_error", {
        at: new Date().toISOString(), requestId, code, message,
      });
    } catch { /* DB itself may be the failure */ }
    return Response.json(
      { error: `Something went wrong placing your order. Please try again. Reference: ${requestId}`, requestId },
      { status: 500 },
    );
  }
}
