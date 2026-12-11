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
  return { ok: true, discount: Math.min(discount, subtotal) };
}
