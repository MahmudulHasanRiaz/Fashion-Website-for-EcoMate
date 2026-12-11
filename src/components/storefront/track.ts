"use client";
import { buildTrackEvent, shouldSendEvent, type TrackEventName, type TrackItem } from "@/bridge/tracking";

/** Browser tracking: fires pixel + server mirror with shared eventId for dedupe. */
export function track(name: TrackEventName, items: TrackItem[], opts: { currency: string; ecomateConnected: boolean }) {
  if (!shouldSendEvent(name, opts.ecomateConnected)) return;
  const eventId = crypto.randomUUID();
  const ev = buildTrackEvent(name, items, opts.currency, eventId);
  const w = window as unknown as { fbq?: (...a: unknown[]) => void; ttq?: { track: (...a: unknown[]) => void }; gtag?: (...a: unknown[]) => void };
  try { w.fbq?.("track", name, { content_ids: ev.contentIds, content_type: "product", value: ev.value, currency: ev.currency, num_items: ev.numItems }, { eventID: eventId }); } catch { /* noop */ }
  try { w.ttq?.track(name === "Purchase" ? "CompletePayment" : name, { contents: ev.contents.map((c) => ({ content_id: c.id, quantity: c.quantity, price: c.item_price })), value: ev.value, currency: ev.currency }, { event_id: eventId }); } catch { /* noop */ }
  try { w.gtag?.("event", name.toLowerCase(), { value: ev.value, currency: ev.currency, items: ev.contents.map((c) => ({ item_id: c.id, quantity: c.quantity, price: c.item_price })) }); } catch { /* noop */ }
  const cookie = (k: string) => document.cookie.match(new RegExp(`(?:^|; )${k}=([^;]*)`))?.[1];
  fetch("/api/tracking", { method: "POST", headers: { "content-type": "application/json" }, keepalive: true,
    body: JSON.stringify({ name, eventId, value: ev.value, currency: ev.currency, contentIds: ev.contentIds, fbp: cookie("_fbp"), fbc: cookie("_fbc") }) }).catch(() => {});
}
export function captureAttribution(): Record<string, string> {
  const out: Record<string, string> = {};
  const cookie = (k: string) => document.cookie.match(new RegExp(`(?:^|; )${k}=([^;]*)`))?.[1];
  if (cookie("_fbp")) out.fbp = decodeURIComponent(cookie("_fbp")!);
  if (cookie("_fbc")) out.fbc = decodeURIComponent(cookie("_fbc")!);
  const params = new URLSearchParams(location.search);
  for (const k of ["ttclid", "gclid", "utm_source", "utm_medium", "utm_campaign"]) {
    const v = params.get(k) ?? sessionStorage.getItem(`attr_${k}`);
    if (v) { out[k] = v; sessionStorage.setItem(`attr_${k}`, v); }
  }
  return out;
}
