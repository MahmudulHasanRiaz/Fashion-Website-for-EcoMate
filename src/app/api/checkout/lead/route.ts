import { rateLimit, clientIp, tooManyRequests } from "@/server/rate-limit";
import { captureCheckoutLead, type LeadInput } from "@/server/orders/checkout-lead";
import { BodyTooLargeError, bodyTooLarge, forbiddenOrigin, originAllowed, readJsonCapped } from "@/server/http";
export const dynamic = "force-dynamic";
/** Incomplete-checkout lead capture (fire-and-forget from the checkout form). */
export async function POST(req: Request) {
  if (!originAllowed(req)) return forbiddenOrigin();
  if (!rateLimit("checkout-lead", clientIp(req), 20, 60_000)) return tooManyRequests();
  let body: LeadInput;
  try {
    const parsed = await readJsonCapped<LeadInput>(req);
    if (!parsed || typeof parsed !== "object") throw new Error("bad json");
    body = parsed;
  } catch (e) {
    if (e instanceof BodyTooLargeError) return bodyTooLarge();
    return Response.json({ ok: false }, { status: 400 });
  }
  try {
    const result = await captureCheckoutLead(body);
    return Response.json(result, { status: result.ok ? 200 : 422 });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
