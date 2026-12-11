import { rateLimit, clientIp, tooManyRequests } from "@/server/rate-limit";
import { loadStoreConfig } from "@/server/settings/load";
import { isPurchaseEventName, shouldSendEvent, type TrackEventName } from "@/bridge/tracking";
import { BodyTooLargeError, bodyTooLarge, forbiddenOrigin, originAllowed, readJsonCapped } from "@/server/http";
import { sanitizePixelId } from "@/lib/validate";
export const dynamic = "force-dynamic";
/**
 * Server-side event mirror. Browser posts the same eventId; we forward to
 * Meta CAPI when META_CAPI_TOKEN is configured. (TikTok/GA4 are
 * browser-only for now — no server token settings exist for them.)
 * Purchase is refused when EcoMate-connected (EcoMate sends it).
 */
export async function POST(req: Request) {
  if (!originAllowed(req)) return forbiddenOrigin();
  if (!rateLimit("tracking", clientIp(req), 60, 60_000)) return tooManyRequests();
  let body: {
    name?: string; eventId?: string; value?: number; currency?: string;
    contentIds?: string[]; contents?: { id: string; quantity: number; item_price: number }[];
    numItems?: number; transactionId?: string; searchTerm?: string; fbp?: string; fbc?: string;
  };
  try {
    const parsed = await readJsonCapped<typeof body>(req);
    if (!parsed || typeof parsed !== "object") throw new Error("bad json");
    body = parsed;
  } catch (e) {
    if (e instanceof BodyTooLargeError) return bodyTooLarge();
    return Response.json({ ok: false }, { status: 400 });
  }
  const config = await loadStoreConfig();
  const ALLOWED: TrackEventName[] = ["PageView", "ViewContent", "AddToCart", "InitiateCheckout", "Purchase", "Search"];
  const rawName = body.name ?? "PageView";
  // Purchase under any alias (purchase / CompletePayment) is suppressed
  // when EcoMate-connected, never forwarded to a pixel/CAPI topic.
  if (isPurchaseEventName(rawName) && config.ecomateConnected)
    return Response.json({ ok: true, suppressed: true });
  const name = (isPurchaseEventName(rawName) ? "Purchase" : rawName) as TrackEventName;
  if (!ALLOWED.includes(name)) return Response.json({ ok: false }, { status: 400 });
  if (!shouldSendEvent(name, config.ecomateConnected)) return Response.json({ ok: true, suppressed: true });
  // Clamp client-supplied values: this endpoint is unauthenticated.
  const value = Number.isFinite(body.value) ? Math.min(Math.max(Number(body.value), 0), 10_000_000) : undefined;
  const contentIds = Array.isArray(body.contentIds)
    ? body.contentIds.filter((c) => typeof c === "string").slice(0, 100).map((c) => c.slice(0, 128))
    : undefined;
  const contents = Array.isArray(body.contents)
    ? body.contents.slice(0, 100).map((c) => ({
        id: String(c.id).slice(0, 128),
        quantity: Math.min(Math.max(Math.floor(Number(c.quantity) || 1), 1), 999),
        item_price: Number.isFinite(c.item_price) ? Math.max(Number(c.item_price), 0) : 0,
      }))
    : undefined;
  const sent: string[] = [];
  const metaToken = process.env.META_CAPI_TOKEN;
  const metaPixelId = sanitizePixelId(config.tracking.metaPixelId);
  if (metaPixelId && metaToken) {
    try {
      // Token in the POST body, never the URL (URLs land in logs).
      const res = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(metaPixelId)}/events`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          access_token: metaToken,
          data: [{
            event_name: name, event_time: Math.floor(Date.now() / 1000),
            event_id: typeof body.eventId === "string" ? body.eventId.slice(0, 128) : undefined,
            action_source: "website",
            event_source_url: req.headers.get("referer")?.split("?")[0],
            user_data: {
              fbp: typeof body.fbp === "string" ? body.fbp.slice(0, 256) : undefined,
              fbc: typeof body.fbc === "string" ? body.fbc.slice(0, 256) : undefined,
              client_ip_address: clientIp(req) ?? undefined,
              client_user_agent: req.headers.get("user-agent") ?? undefined,
            },
            custom_data: {
              value, currency: /^[A-Z]{3}$/.test(body.currency ?? "") ? body.currency : config.currency.code,
              content_ids: contentIds, contents, content_type: "product",
              num_items: Number.isFinite(body.numItems) ? Math.min(Math.max(Math.floor(Number(body.numItems)), 0), 9999) : undefined,
              ...(body.transactionId ? { order_id: String(body.transactionId).slice(0, 128) } : {}),
              ...(body.searchTerm ? { search_string: String(body.searchTerm).slice(0, 256) } : {}),
            },
          }],
        }),
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) sent.push("meta");
    } catch { /* tracking never breaks shopping */ }
  }
  return Response.json({ ok: true, sent });
}
