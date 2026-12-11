import { rateLimit, clientIp, tooManyRequests } from "@/server/rate-limit";
import { captureCheckoutLead, type LeadInput } from "@/server/orders/checkout-lead";
export const dynamic = "force-dynamic";
/** Incomplete-checkout lead capture (fire-and-forget from the checkout form). */
export async function POST(req: Request) {
  if (!rateLimit("checkout-lead", clientIp(req), 20, 60_000)) return tooManyRequests();
  let body: LeadInput;
  try { body = await req.json(); } catch { return Response.json({ ok: false }, { status: 400 }); }
  try {
    const result = await captureCheckoutLead(body);
    return Response.json(result, { status: result.ok ? 200 : 422 });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
