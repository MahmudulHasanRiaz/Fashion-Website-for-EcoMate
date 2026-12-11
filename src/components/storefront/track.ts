"use client";
import {
  buildTrackEvent, shouldSendEvent, sanitizeTrackingUrl, GA4_EVENT_NAMES, TIKTOK_EVENT_NAMES,
  ATTRIBUTION_KEYS, type TrackEventName, type TrackItem,
} from "@/bridge/tracking";

/** Browser tracking: pixel + server mirror with shared eventId for dedupe.
 *  Storefront layout publishes currency/connected state on window (see
 *  TrackingInit) so cart/PDP/checkout call sites need no prop plumbing. */
export interface TrackingContext { currency: string; ecomateConnected: boolean }
declare global {
  interface Window { __tracking?: TrackingContext }
}
export function setTrackingContext(ctx: TrackingContext) {
  if (typeof window !== "undefined") window.__tracking = ctx;
}
export interface TrackOptions extends Partial<TrackingContext> {
  eventId?: string;
  /** Override event value (poisha) — Purchase uses the order total. */
  valuePoisha?: number;
  transactionId?: string;
  searchTerm?: string;
  shippingPoisha?: number;
  coupon?: string;
}
export function track(name: TrackEventName, items: TrackItem[], opts: TrackOptions = {}) {
  const ctx = typeof window !== "undefined" ? window.__tracking : undefined;
  const currency = opts.currency ?? ctx?.currency ?? "BDT";
  // Connected state can only be raised, never downgraded by a caller:
  // when EcoMate is connected the starter must not send Purchase via
  // any pixel, whatever a call site passes.
  const ecomateConnected = Boolean(opts.ecomateConnected || ctx?.ecomateConnected);
  if (!shouldSendEvent(name, ecomateConnected)) return;
  const eventId = opts.eventId ?? crypto.randomUUID();
  const ev = buildTrackEvent(name, items, currency, eventId);
  const value = opts.valuePoisha !== undefined ? opts.valuePoisha / 100 : ev.value;
  const w = window as unknown as { fbq?: (...a: unknown[]) => void; ttq?: { track: (...a: unknown[]) => void }; gtag?: (...a: unknown[]) => void };
  try { w.fbq?.("track", name, {
    content_ids: ev.contentIds, content_type: "product", value, currency,
    num_items: ev.numItems, contents: ev.contents.map((c) => ({ id: c.id, quantity: c.quantity, item_price: c.item_price })),
    ...(opts.searchTerm ? { search_string: opts.searchTerm } : {}),
    ...(opts.transactionId ? { order_id: opts.transactionId } : {}),
  }, { eventID: eventId }); } catch { /* noop */ }
  try { w.ttq?.track(TIKTOK_EVENT_NAMES[name], {
    contents: ev.contents.map((c) => ({ content_id: c.id, quantity: c.quantity, price: c.item_price })),
    value, currency, ...(opts.searchTerm ? { query: opts.searchTerm } : {}),
  }, { event_id: eventId }); } catch { /* noop */ }
  try { w.gtag?.("event", GA4_EVENT_NAMES[name], {
    value, currency,
    items: ev.contents.map((c) => ({ item_id: c.id, item_name: c.name, quantity: c.quantity, price: c.item_price })),
    ...(opts.transactionId ? { transaction_id: opts.transactionId } : {}),
    ...(opts.searchTerm ? { search_term: opts.searchTerm } : {}),
    ...(opts.shippingPoisha !== undefined ? { shipping: opts.shippingPoisha / 100 } : {}),
    ...(opts.coupon ? { coupon: opts.coupon } : {}),
  }); } catch { /* noop */ }
  const cookie = (k: string) => document.cookie.match(new RegExp(`(?:^|; )${k}=([^;]*)`))?.[1];
  fetch("/api/tracking", { method: "POST", headers: { "content-type": "application/json" }, keepalive: true,
    body: JSON.stringify({ name, eventId, value, currency, contentIds: ev.contentIds,
      contents: ev.contents, numItems: ev.numItems, transactionId: opts.transactionId,
      searchTerm: opts.searchTerm, fbp: cookie("_fbp"), fbc: cookie("_fbc") ?? storedAttribution().fbc }) }).catch(() => {});
}

/** SPA PageView (initial load is fired by the pixel init scripts). */
export function trackPageView() {
  const w = window as unknown as { fbq?: (...a: unknown[]) => void; ttq?: { page: () => void }; gtag?: (...a: unknown[]) => void };
  const eventId = crypto.randomUUID();
  try { w.fbq?.("track", "PageView", {}, { eventID: eventId }); } catch { /* noop */ }
  try { w.ttq?.page(); } catch { /* noop */ }
  try { w.gtag?.("event", "page_view", { page_location: sanitizeTrackingUrl(location.href), page_path: location.pathname }); } catch { /* noop */ }
  const cookie = (k: string) => document.cookie.match(new RegExp(`(?:^|; )${k}=([^;]*)`))?.[1];
  fetch("/api/tracking", { method: "POST", headers: { "content-type": "application/json" }, keepalive: true,
    body: JSON.stringify({ name: "PageView", eventId, fbp: cookie("_fbp"), fbc: cookie("_fbc") }) }).catch(() => {});
}

const ATTR_TTL_MS = 30 * 24 * 60 * 60 * 1000;
function storedAttribution(): Record<string, string> {
  try {
    const raw = localStorage.getItem("attribution");
    if (!raw) return {};
    const parsed = JSON.parse(raw) as { at?: number; values?: Record<string, string> };
    if (!parsed.at || Date.now() - parsed.at > ATTR_TTL_MS) return {};
    return parsed.values ?? {};
  } catch { return {}; }
}
/** Capture attribution on landing (not just checkout): UTM/click ids from
 *  the URL are persisted 30 days in localStorage + a first-party cookie;
 *  fbclid is converted to the fbc format Meta expects. */
export function captureAttributionFromUrl(): Record<string, string> {
  const values = { ...storedAttribution() };
  const params = new URLSearchParams(location.search);
  let changed = false;
  for (const k of ATTRIBUTION_KEYS) {
    const v = params.get(k);
    if (v) { values[k] = v.slice(0, 512); changed = true; }
  }
  if (values.fbclid && !values.fbc) {
    values.fbc = `fb.1.${Date.now()}.${values.fbclid}`;
    changed = true;
  }
  if (changed) {
    try {
      localStorage.setItem("attribution", JSON.stringify({ at: Date.now(), values }));
      document.cookie = `attribution=${encodeURIComponent(JSON.stringify(values))}; path=/; max-age=${ATTR_TTL_MS / 1000}; SameSite=Lax`;
    } catch { /* private mode */ }
  }
  return values;
}
export function captureAttribution(): Record<string, string> {
  const out = captureAttributionFromUrl();
  const cookie = (k: string) => document.cookie.match(new RegExp(`(?:^|; )${k}=([^;]*)`))?.[1];
  if (cookie("_fbp")) out.fbp = decodeURIComponent(cookie("_fbp")!);
  if (cookie("_fbc")) out.fbc = decodeURIComponent(cookie("_fbc")!);
  return out;
}
