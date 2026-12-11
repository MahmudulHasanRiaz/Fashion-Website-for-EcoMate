import { rateLimit, clientIp, tooManyRequests } from "@/server/rate-limit";
import { loadStoreConfig } from "@/server/settings/load";
import { shouldSendEvent, type TrackEventName } from "@/bridge/tracking";
export const dynamic = "force-dynamic";
/**
 * Server-side event mirror. Browser posts the same eventId; we forward to
 * Meta CAPI / TikTok Events API when tokens are configured in env.
 * Purchase is refused when EcoMate-connected (EcoMate sends it).
 */
export async function POST(req: Request) {
  if (!rateLimit("tracking", clientIp(req), 120, 60_000)) return tooManyRequests();
  let body: { name?: string; eventId?: string; value?: number; currency?: string; contentIds?: string[]; fbp?: string; fbc?: string };
  try { body = await req.json(); } catch { return Response.json({ ok: false }, { status: 400 }); }
  const config = await loadStoreConfig();
  const ALLOWED: TrackEventName[] = ["PageView", "ViewContent", "AddToCart", "InitiateCheckout", "Purchase", "Search"];
  const name = (body.name ?? "PageView") as TrackEventName;
  if (!ALLOWED.includes(name)) return Response.json({ ok: false }, { status: 400 });
  if (!shouldSendEvent(name, config.ecomateConnected)) return Response.json({ ok: true, suppressed: true });
  const sent: string[] = [];
  const metaToken = process.env.META_CAPI_TOKEN;
  if (config.tracking.metaPixelId && metaToken) {
    try {
      const res = await fetch(`https://graph.facebook.com/v21.0/${config.tracking.metaPixelId}/events?access_token=${metaToken}`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ data: [{ event_name: name, event_time: Math.floor(Date.now() / 1000), event_id: body.eventId,
          action_source: "website", user_data: { fbp: body.fbp, fbc: body.fbc, client_ip_address: clientIp(req) ?? undefined },
          custom_data: { value: body.value, currency: body.currency ?? config.currency.code, content_ids: body.contentIds, content_type: "product" } }] }),
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) sent.push("meta");
    } catch { /* tracking never breaks shopping */ }
  }
  return Response.json({ ok: true, sent });
}
