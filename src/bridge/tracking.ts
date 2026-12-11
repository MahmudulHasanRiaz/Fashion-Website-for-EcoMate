/**
 * Tracking switch (Boss final model):
 * - Standalone: full browser + server tracking from starter, incl. Purchase.
 * - EcoMate-connected: pre-purchase browser + server still from starter;
 *   Purchase is suppressed here — EcoMate sends it; attribution rides the order.
 * content_id = SKU everywhere (fallback: external id).
 */
export type TrackEventName = "PageView" | "ViewContent" | "AddToCart" | "InitiateCheckout" | "Purchase" | "Search";
export interface TrackItem { sku?: string | null; externalId?: string | null; name?: string; pricePoisha?: number; qty?: number }
export interface TrackEvent {
  name: TrackEventName; contentIds: string[]; value: number; currency: string;
  numItems: number; eventId: string; contents: { id: string; quantity: number; item_price: number }[];
}
export const contentId = (i: TrackItem) => i.sku?.trim() || i.externalId?.trim() || "";
export function shouldSendEvent(name: TrackEventName, ecomateConnected: boolean): boolean {
  if (name === "Purchase" && ecomateConnected) return false;
  return true;
}
export function buildTrackEvent(name: TrackEventName, items: TrackItem[], currency: string, eventId: string): TrackEvent {
  const contents = items.map((i) => ({ id: contentId(i), quantity: i.qty ?? 1, item_price: (i.pricePoisha ?? 0) / 100 })).filter((c) => c.id);
  return {
    name, contentIds: contents.map((c) => c.id), contents,
    value: contents.reduce((s, c) => s + c.item_price * c.quantity, 0),
    currency, numItems: contents.reduce((s, c) => s + c.quantity, 0), eventId,
  };
}
/** Attribution captured at checkout and sent with the order to EcoMate. */
export function pickAttribution(source: Record<string, string | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of ["fbp", "fbc", "ttclid", "gclid", "utm_source", "utm_medium", "utm_campaign"])
    if (source[k]) out[k] = source[k]!;
  return out;
}
