import { describe, expect, it } from "vitest";
import {
  canTransition, shouldReleaseStock, coupledPaymentStatus, allowedNextStatuses,
} from "@/commerce/order-status";
import { couponDiscount, validateCouponRule, type CouponRule } from "@/commerce/coupon";
import { isValidIdempotencyKey, normalizeTransactionId, qtyError } from "@/commerce/checkout";
import {
  DEFAULT_SHIPPING, shippingChargeStrict, validateShippingConfig, validateCurrency,
} from "@/commerce/shipping";
import { summariseOrders, reportWindows, dhakaDayStart, topProducts } from "@/commerce/report";
import { priceToPoisha } from "@/bridge/crypto";
import { slugify } from "@/lib/slug";

describe("order transitions", () => {
  it("allows the normal journey, blocks skips and resurrections", () => {
    expect(canTransition("pending", "confirmed")).toBe(true);
    expect(canTransition("confirmed", "processing")).toBe(true);
    expect(canTransition("processing", "shipped")).toBe(true);
    expect(canTransition("shipped", "delivered")).toBe(true);
    expect(canTransition("delivered", "completed")).toBe(true);
    expect(canTransition("pending", "delivered")).toBe(false);
    expect(canTransition("cancelled", "confirmed")).toBe(false);
    expect(canTransition("refunded", "pending")).toBe(false);
    expect(canTransition("delivered", "cancelled")).toBe(false);
    expect(canTransition("pending", "bogus")).toBe(false);
    expect(canTransition("bogus", "pending")).toBe(false);
  });
  it("same -> same is an idempotent no-op (bridge re-push)", () => {
    expect(canTransition("shipped", "shipped")).toBe(true);
    expect(allowedNextStatuses("cancelled")).toEqual(["cancelled"]);
  });
  it("restock/coupon release fires once, only entering a release state", () => {
    expect(shouldReleaseStock("confirmed", "cancelled", false)).toBe(true);
    expect(shouldReleaseStock("delivered", "returned", false)).toBe(true);
    expect(shouldReleaseStock("returned", "refunded", true)).toBe(false); // already released
    expect(shouldReleaseStock("returned", "refunded", false)).toBe(false); // from release state
    expect(shouldReleaseStock("pending", "confirmed", false)).toBe(false);
    expect(shouldReleaseStock("cancelled", "cancelled", false)).toBe(false);
  });
  it("delivered COD becomes paid; refunded marks payment refunded", () => {
    expect(coupledPaymentStatus("delivered", "cod", "unpaid")).toBe("paid");
    expect(coupledPaymentStatus("completed", "cod", "unpaid")).toBe("paid");
    expect(coupledPaymentStatus("delivered", "manual", "pending_verification")).toBeNull();
    expect(coupledPaymentStatus("refunded", "manual", "paid")).toBe("refunded");
    expect(coupledPaymentStatus("refunded", "cod", "unpaid")).toBeNull();
    expect(coupledPaymentStatus("cancelled", "cod", "unpaid")).toBeNull();
  });
});

describe("coupon integrity", () => {
  const base: CouponRule = {
    code: "EID10", type: "percent", value: 10, minSubtotal: 0, maxDiscount: null,
    active: true, startsAt: null, endsAt: null, usageLimit: null, usedCount: 0,
  };
  it("discount is clamped to [0, subtotal] even with corrupt values", () => {
    expect(couponDiscount({ ...base, value: -50 }, 100000)).toEqual({ ok: true, discount: 0 });
    expect(couponDiscount({ ...base, type: "fixed", value: -500 }, 100000)).toEqual({ ok: true, discount: 0 });
    expect(couponDiscount({ ...base, maxDiscount: -100 }, 100000)).toEqual({ ok: true, discount: 0 });
    expect(couponDiscount({ ...base, value: 150 }, 100000)).toEqual({ ok: true, discount: 100000 });
  });
  it("validateCouponRule rejects negative/over-100/bad dates", () => {
    const ok = { code: "X", type: "percent", value: 10, minSubtotal: 0, maxDiscount: null, usageLimit: null };
    expect(validateCouponRule(ok)).toBeNull();
    expect(validateCouponRule({ ...ok, value: 101 })).toMatch(/100/);
    expect(validateCouponRule({ ...ok, value: -1 })).toMatch(/above 0/);
    expect(validateCouponRule({ ...ok, maxDiscount: -5 })).toMatch(/negative/);
    expect(validateCouponRule({ ...ok, usageLimit: 0 })).toMatch(/at least 1/);
    expect(validateCouponRule({ ...ok, startsAt: new Date("2026-02-01"), endsAt: new Date("2026-01-01") }))
      .toMatch(/after its start/);
    expect(validateCouponRule({ ...ok, endsAt: new Date("not-a-date") })).toMatch(/invalid/);
  });
});

describe("checkout idempotency + txn + qty", () => {
  it("idempotency key shape", () => {
    expect(isValidIdempotencyKey("a".repeat(32))).toBe(true);
    expect(isValidIdempotencyKey("short")).toBe(false);
    expect(isValidIdempotencyKey("has space in it......")).toBe(false);
    expect(isValidIdempotencyKey(undefined)).toBe(false);
  });
  it("transaction ids normalize case/space for uniqueness", () => {
    expect(normalizeTransactionId(" 9hx7k2lmnp ")).toBe("9HX7K2LMNP");
    expect(normalizeTransactionId(undefined)).toBe("");
  });
  it("qty bounds surface instead of silently clamping", () => {
    expect(qtyError(1)).toBeNull();
    expect(qtyError(99)).toBeNull();
    expect(qtyError(150)).toMatch(/99/);
    expect(qtyError(0)).toMatch(/at least 1/);
    expect(qtyError(1.5)).toMatch(/at least 1/);
  });
});

describe("shipping strictness + config validation", () => {
  it("unknown option is rejected, not silently cheapest", () => {
    const cfg = { ...DEFAULT_SHIPPING, mode: "options" as const };
    expect(shippingChargeStrict(cfg, { subtotal: 1000, optionId: "nope" }).ok).toBe(false);
    expect(shippingChargeStrict(cfg, { subtotal: 1000, optionId: "inside-dhaka" }))
      .toEqual({ ok: true, charge: 6000, district: null });
  });
  it("district casing normalized, unknown district rejected", () => {
    const r = shippingChargeStrict(DEFAULT_SHIPPING,
      { subtotal: 1000, district: " dhaka ", knownDistricts: ["Dhaka", "Sylhet"] });
    expect(r).toEqual({ ok: true, charge: 6000, district: "Dhaka" });
    expect(shippingChargeStrict(DEFAULT_SHIPPING,
      { subtotal: 1000, district: "Atlantis", knownDistricts: ["Dhaka"] }).ok).toBe(false);
    // Known district without a specific charge uses the default.
    expect(shippingChargeStrict(DEFAULT_SHIPPING,
      { subtotal: 1000, district: "sylhet", knownDistricts: ["Dhaka", "Sylhet"] }))
      .toEqual({ ok: true, charge: 12000, district: "Sylhet" });
  });
  it("config schema validation", () => {
    expect(validateShippingConfig(DEFAULT_SHIPPING)).not.toBeNull();
    expect(validateShippingConfig({ ...DEFAULT_SHIPPING, options: "x" })).toBeNull();
    expect(validateShippingConfig({ ...DEFAULT_SHIPPING, defaultCharge: -1 })).toBeNull();
    expect(validateShippingConfig({ ...DEFAULT_SHIPPING, districtCharges: { Dhaka: "60" } })).toBeNull();
    expect(validateShippingConfig({ ...DEFAULT_SHIPPING, mode: "options", options: [] })).toBeNull();
    expect(validateCurrency({ code: "BDT", symbol: "৳" })).toEqual({ code: "BDT", symbol: "৳" });
    expect(validateCurrency({ code: "bdt", symbol: "৳" })).toBeNull();
    expect(validateCurrency({ code: "BDT" })).toBeNull();
  });
});

describe("revenue definition + Dhaka boundary", () => {
  it("cancelled/returned/refunded never count, everywhere", () => {
    const since = new Date("2026-12-01T00:00:00Z");
    const orders = ["pending", "delivered", "cancelled", "returned", "refunded"].map((status) => ({
      total: 10000, status, createdAt: new Date("2026-12-10T00:00:00Z"),
    }));
    expect(summariseOrders(orders, since)).toEqual({ orders: 2, revenue: 20000 });
    const top = topProducts([
      { name: "A", sku: "A1", qty: 3, price: 100, status: "delivered" },
      { name: "A", sku: "A1", qty: 5, price: 100, status: "returned" },
    ]);
    expect(top[0]).toEqual({ name: "A", sku: "A1", qty: 3, revenue: 300 });
  });
  it("day start is Asia/Dhaka midnight (UTC+6)", () => {
    // 2026-12-11T20:00Z = 2026-12-12 02:00 Dhaka -> day start 2026-12-11T18:00Z
    expect(dhakaDayStart(new Date("2026-12-11T20:00:00Z")).toISOString())
      .toBe("2026-12-11T18:00:00.000Z");
    const w = reportWindows(new Date("2026-12-11T20:00:00Z"));
    expect(w.today.toISOString()).toBe("2026-12-11T18:00:00.000Z");
    expect(w.month.getTime()).toBe(w.today.getTime() - 29 * 864e5);
  });
});

describe("bridge price + slug strictness", () => {
  it("priceToPoisha rejects grouped/negative/3-decimal", () => {
    expect(priceToPoisha("250.00")).toBe(25000);
    expect(priceToPoisha("0.00")).toBe(0);
    expect(() => priceToPoisha("1,250.00")).toThrow(RangeError);
    expect(() => priceToPoisha("-10.00")).toThrow(RangeError);
    expect(() => priceToPoisha("250.999")).toThrow(RangeError);
    expect(() => priceToPoisha("abc")).toThrow(RangeError);
    expect(() => priceToPoisha(-5)).toThrow(RangeError);
  });
  it("Bangla-only names slugify stably (same slug every sync)", () => {
    expect(slugify("ঢাকা ফ্যাশন")).toBe(slugify("ঢাকা ফ্যাশন"));
    expect(slugify("ঢাকা ফ্যাশন")).toMatch(/^item-[a-z0-9]+$/);
    expect(slugify("ঢাকা")).not.toBe(slugify("চট্টগ্রাম"));
    expect(slugify("Men's Panjabi!")).toBe("men-s-panjabi");
  });
});
