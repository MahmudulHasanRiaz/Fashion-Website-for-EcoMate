/**
 * Admin manual (phone/inbox) orders — pure rules shared by the admin form
 * (live totals) and the server (authoritative recompute in placeOrder).
 * Money is integer poisha everywhere.
 */
import { shippingCharge, type ShippingConfig } from "./shipping";
export const ORDER_SOURCES = ["website", "phone", "whatsapp", "facebook", "walk_in"] as const;
export type OrderSource = (typeof ORDER_SOURCES)[number];
export const MANUAL_ORDER_SOURCES = ["phone", "whatsapp", "facebook", "walk_in"] as const;
export type ManualOrderSource = (typeof MANUAL_ORDER_SOURCES)[number];
export const ORDER_SOURCE_LABELS: Record<OrderSource, string> = {
  website: "Website", phone: "Phone", whatsapp: "WhatsApp",
  facebook: "Facebook", walk_in: "Walk-in",
};
export const isManualOrderSource = (v: unknown): v is ManualOrderSource =>
  typeof v === "string" && (MANUAL_ORDER_SOURCES as readonly string[]).includes(v);
export const orderSourceLabel = (v: string | null | undefined): string =>
  ORDER_SOURCE_LABELS[(v ?? "website") as OrderSource] ?? "Website";

const MAX_POISHA = 100_000_000;
const isPoisha = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= MAX_POISHA;

export interface ManualTotalsInput {
  subtotal: number;
  couponDiscount: number;
  /** Extra discount the admin gives by hand, poisha. */
  manualDiscount: number;
  /** Auto delivery charge from shipping settings, poisha. */
  autoDelivery: number;
  /** Admin override; null/undefined = use the auto charge. */
  deliveryOverride?: number | null;
}
export type ManualTotals =
  | { ok: true; discount: number; manualDiscount: number; delivery: number; total: number }
  | { ok: false; error: string };

/**
 * Coupon + manual discount stack, capped at the subtotal (an order never
 * goes negative; the manual part shrinks first so the coupon the customer
 * was promised stays whole). Delivery override replaces the auto charge.
 */
export function manualOrderTotals(input: ManualTotalsInput): ManualTotals {
  const { subtotal, couponDiscount, manualDiscount, autoDelivery, deliveryOverride } = input;
  if (![subtotal, couponDiscount, manualDiscount, autoDelivery].every(isPoisha))
    return { ok: false, error: "Amounts must be whole, non-negative numbers" };
  if (deliveryOverride !== null && deliveryOverride !== undefined && !isPoisha(deliveryOverride))
    return { ok: false, error: "Delivery charge must be a whole, non-negative amount" };
  const coupon = Math.min(couponDiscount, subtotal);
  const manual = Math.min(manualDiscount, subtotal - coupon);
  const discount = coupon + manual;
  const delivery = deliveryOverride ?? autoDelivery;
  const total = subtotal - discount + delivery;
  if (total < 0 || total > MAX_POISHA) return { ok: false, error: "Order total is out of range" };
  return { ok: true, discount, manualDiscount: manual, delivery, total };
}

/**
 * Auto delivery for the manual-order preview — MUST match the server:
 * placeOrder charges shipping on (subtotal - coupon discount) only; the
 * by-hand manual discount does NOT count toward the free-delivery
 * threshold. (Preview previously subtracted it too, so the form could
 * show a delivery charge the server then waived, or vice versa.)
 */
export function manualAutoDelivery(
  shipping: ShippingConfig,
  input: { subtotal: number; couponDiscount: number; optionId?: string; district?: string },
): number {
  return shippingCharge(shipping, {
    subtotal: Math.max(0, input.subtotal - Math.min(input.couponDiscount, input.subtotal)),
    optionId: input.optionId, district: input.district,
  });
}

/** Taka text from a form field ("1,250.50") -> poisha, or null when invalid/empty. */
export function parseTakaToPoisha(raw: string | null | undefined): number | null {
  const cleaned = String(raw ?? "").replace(/[,\s]/g, "");
  if (!cleaned) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const poisha = Math.round(Number(cleaned) * 100);
  return isPoisha(poisha) ? poisha : null;
}

/**
 * Duplicate-order signature: same phone + same variant/qty set. Compared
 * against recent orders so a double-taken phone order warns before saving.
 */
export function orderItemsSignature(items: { variantId: string; qty: number }[]): string {
  const agg = new Map<string, number>();
  for (const i of items) agg.set(i.variantId, (agg.get(i.variantId) ?? 0) + i.qty);
  return [...agg.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([id, qty]) => `${id}x${qty}`).join("|");
}
