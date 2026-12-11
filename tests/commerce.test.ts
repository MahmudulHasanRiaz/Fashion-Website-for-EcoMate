import { describe, expect, it } from "vitest";
import { shippingCharge, DEFAULT_SHIPPING } from "@/commerce/shipping";
import { couponDiscount, type CouponRule } from "@/commerce/coupon";
import { addItem, cartSubtotal, setQty, type CartItem } from "@/commerce/cart";

describe("shipping charge — both EcoMate modes", () => {
  it("auto_district: Dhaka charge, other district default", () => {
    expect(shippingCharge(DEFAULT_SHIPPING, { subtotal: 100000, district: "Dhaka" })).toBe(6000);
    expect(shippingCharge(DEFAULT_SHIPPING, { subtotal: 100000, district: "Sylhet" })).toBe(12000);
  });
  it("options: customer-selected option charge", () => {
    const cfg = { ...DEFAULT_SHIPPING, mode: "options" as const };
    expect(shippingCharge(cfg, { subtotal: 100000, optionId: "inside-dhaka" })).toBe(6000);
    expect(shippingCharge(cfg, { subtotal: 100000, optionId: "outside-dhaka" })).toBe(12000);
  });
  it("free delivery above limit in both modes", () => {
    expect(shippingCharge(DEFAULT_SHIPPING, { subtotal: 200000, district: "Sylhet" })).toBe(0);
    const cfg = { ...DEFAULT_SHIPPING, mode: "options" as const };
    expect(shippingCharge(cfg, { subtotal: 250000, optionId: "outside-dhaka" })).toBe(0);
  });
});
const base: CouponRule = { code: "WELCOME10", type: "percent", value: 10, minSubtotal: 100000,
  maxDiscount: 30000, active: true, startsAt: null, endsAt: null, usageLimit: null, usedCount: 0 };
describe("coupon", () => {
  it("percent with cap", () => {
    expect(couponDiscount(base, 200000)).toEqual({ ok: true, discount: 20000 });
    expect(couponDiscount(base, 500000)).toEqual({ ok: true, discount: 30000 });
  });
  it("below minimum rejected", () => { expect(couponDiscount(base, 50000).ok).toBe(false); });
  it("expired / inactive / limit rejected", () => {
    expect(couponDiscount({ ...base, endsAt: new Date("2020-01-01") }, 200000).ok).toBe(false);
    expect(couponDiscount({ ...base, active: false }, 200000).ok).toBe(false);
    expect(couponDiscount({ ...base, usageLimit: 5, usedCount: 5 }, 200000).ok).toBe(false);
  });
  it("fixed coupon never exceeds subtotal", () => {
    expect(couponDiscount({ ...base, type: "fixed", value: 999999, maxDiscount: null }, 150000))
      .toEqual({ ok: true, discount: 150000 });
  });
});
describe("cart", () => {
  const item = (variantId: string, price: number, qty: number): CartItem => ({
    variantId, productId: "p", slug: "s", name: "n", sku: "k", size: null, colour: null, price, image: "", qty });
  it("add merges same variant, subtotal in poisha", () => {
    let items = addItem([], item("v1", 145000, 1));
    items = addItem(items, item("v1", 145000, 2));
    items = addItem(items, item("v2", 65000, 1));
    expect(items).toHaveLength(2);
    expect(cartSubtotal(items)).toBe(145000 * 3 + 65000);
  });
  it("setQty 0 removes", () => {
    expect(setQty([item("v1", 100, 1)], "v1", 0)).toHaveLength(0);
  });
});
