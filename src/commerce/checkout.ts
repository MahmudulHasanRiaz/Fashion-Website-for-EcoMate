/** Pure checkout helpers (unit-tested). */
export const isValidIdempotencyKey = (v: unknown): v is string =>
  typeof v === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(v);
/** Manual-payment transaction ids are case-insensitive at bKash/Nagad. */
export const normalizeTransactionId = (v: unknown): string =>
  typeof v === "string" ? v.trim().toUpperCase().slice(0, 128) : "";
/** Signed-int poisha columns: reject totals that cannot be stored. */
export const MAX_POISHA = 2_147_483_647;
/**
 * Canonical idempotency payload: every field that defines the order, in a
 * stable order with items aggregated/sorted, so the server can hash the
 * incoming payload and the stored order snapshot and 409 on any mismatch
 * (same key, different order) instead of silently replaying the first.
 * Attribution/user-agent are deliberately excluded: a genuine retry may
 * carry fresh tracking cookies without being a different order.
 */
export interface CanonicalOrderPayload {
  name: string; phone: string; email?: string | null;
  district?: string | null; thana?: string | null; addressLine: string;
  shippingOptionId?: string | null;
  paymentMethod: string; manualGatewayId?: string | null;
  transactionId?: string | null; senderNumber?: string | null;
  couponCode?: string | null;
  items: { variantId: string; qty: number }[];
  source?: string | null; note?: string | null;
  manualDiscount?: number | null; deliveryOverride?: number | null;
}
const canonText = (v: string | null | undefined): string => (v ?? "").trim();
export function canonicalOrderPayload(p: CanonicalOrderPayload): string {
  const agg = new Map<string, number>();
  for (const i of p.items) agg.set(i.variantId, (agg.get(i.variantId) ?? 0) + i.qty);
  return JSON.stringify({
    name: canonText(p.name), phone: canonText(p.phone),
    email: canonText(p.email).toLowerCase() || null,
    district: canonText(p.district) || null, thana: canonText(p.thana) || null,
    addressLine: canonText(p.addressLine),
    shippingOptionId: canonText(p.shippingOptionId) || null,
    paymentMethod: p.paymentMethod,
    manualGatewayId: p.paymentMethod === "manual" ? canonText(p.manualGatewayId) || null : null,
    transactionId: p.paymentMethod === "manual" ? normalizeTransactionId(p.transactionId) || null : null,
    senderNumber: p.paymentMethod === "manual" ? canonText(p.senderNumber) || null : null,
    couponCode: canonText(p.couponCode).toUpperCase() || null,
    items: [...agg.entries()].sort(([a], [b]) => a.localeCompare(b))
      .map(([variantId, qty]) => ({ variantId, qty })),
    source: canonText(p.source) || "website",
    note: canonText(p.note) || null,
    manualDiscount: p.manualDiscount ?? 0,
    deliveryOverride: p.deliveryOverride ?? null,
  });
}
export const qtyError = (qty: unknown): string | null => {
  if (!Number.isInteger(qty) || (qty as number) < 1) return "Quantity must be at least 1";
  if ((qty as number) > 99) return "Quantity cannot be more than 99 per item";
  return null;
};
