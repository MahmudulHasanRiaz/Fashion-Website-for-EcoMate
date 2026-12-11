import type { Poisha } from "@/lib/money";
export interface CouponRule {
  code: string; type: "percent" | "fixed"; value: number; // percent 1-100 or poisha
  minSubtotal: Poisha; maxDiscount: Poisha | null; active: boolean;
  startsAt: Date | null; endsAt: Date | null; usageLimit: number | null; usedCount: number;
}
export function couponDiscount(c: CouponRule, subtotal: Poisha, now = new Date()): { ok: true; discount: Poisha } | { ok: false; reason: string } {
  if (!c.active) return { ok: false, reason: "Coupon is not active" };
  if (c.startsAt && now < c.startsAt) return { ok: false, reason: "Coupon is not valid yet" };
  if (c.endsAt && now > c.endsAt) return { ok: false, reason: "Coupon has expired" };
  if (subtotal < c.minSubtotal) return { ok: false, reason: "Order total is below the coupon minimum" };
  if (c.usageLimit !== null && c.usedCount >= c.usageLimit) return { ok: false, reason: "Coupon usage limit reached" };
  let discount = c.type === "percent" ? Math.floor((subtotal * c.value) / 100) : c.value;
  if (c.maxDiscount !== null) discount = Math.min(discount, c.maxDiscount);
  // Clamp to [0, subtotal]: a negative value/max (bad admin/bridge data)
  // must never make the customer pay MORE than the subtotal.
  if (!Number.isFinite(discount)) discount = 0;
  return { ok: true, discount: Math.max(0, Math.min(Math.floor(discount), Math.max(0, subtotal))) };
}

/** Validate a coupon rule before save / bridge config push. Returns error or null. */
export function validateCouponRule(c: {
  code: string; type: string; value: number; minSubtotal: number;
  maxDiscount: number | null; usageLimit: number | null;
  startsAt?: Date | null; endsAt?: Date | null;
}): string | null {
  if (!c.code.trim() || c.code.trim().length > 64) return "Coupon code is required (max 64 characters).";
  if (c.type !== "percent" && c.type !== "fixed") return "Coupon type must be percent or fixed.";
  if (!Number.isInteger(c.value) || c.value <= 0) return "Coupon value must be above 0.";
  if (c.type === "percent" && c.value > 100) return "Percent coupon cannot be more than 100%.";
  if (!Number.isInteger(c.minSubtotal) || c.minSubtotal < 0) return "Minimum subtotal cannot be negative.";
  if (c.maxDiscount !== null && (!Number.isInteger(c.maxDiscount) || c.maxDiscount < 0))
    return "Maximum discount cannot be negative.";
  if (c.usageLimit !== null && (!Number.isInteger(c.usageLimit) || c.usageLimit < 1))
    return "Usage limit must be at least 1, or left empty.";
  if (c.startsAt && Number.isNaN(c.startsAt.getTime())) return "Coupon start date is invalid.";
  if (c.endsAt && Number.isNaN(c.endsAt.getTime())) return "Coupon end date is invalid.";
  if (c.startsAt && c.endsAt && c.endsAt <= c.startsAt) return "Coupon end must be after its start.";
  return null;
}
