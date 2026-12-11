import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { discountPercent, formatMoney } from "@/lib/money";
import { slugify, stableHash } from "@/lib/slug";
import {
  DEFAULT_SHIPPING,
  normalizeDistrictName,
  shippingCharge,
  shippingChargeStrict,
  validateCurrency,
  validateShippingConfig,
  type ShippingConfig,
} from "@/commerce/shipping";
import { couponDiscount, validateCouponRule, type CouponRule } from "@/commerce/coupon";
import {
  GA4_EVENT_NAMES,
  TIKTOK_EVENT_NAMES,
  buildTrackEvent,
  contentId,
  isPurchaseEligible,
  pickAttribution,
  purchaseEventId,
  shouldSendEvent,
  type TrackEventName,
} from "@/bridge/tracking";
import { dhakaDayStart, reportWindows, summariseOrders, toCsv, topProducts } from "@/commerce/report";

/**
 * Workstream C coverage: edge cases for the pure logic the docs describe
 * (money, shipping, coupon, tracking switch, slug, report), plus
 * docs-vs-code guards for the audit O2/O3/O8/O10 claims.
 */

describe("money formatting edges", () => {
  it("zero, sub-taka and exact taka", () => {
    expect(formatMoney(0)).toBe("৳0");
    expect(formatMoney(5)).toBe("৳0.05");
    expect(formatMoney(99)).toBe("৳0.99");
    expect(formatMoney(100)).toBe("৳1");
    expect(formatMoney(101)).toBe("৳1.01");
  });
  it("en-IN (lakh) grouping, not en-US", () => {
    expect(formatMoney(10000000)).toBe("৳1,00,000");
    expect(formatMoney(123456789)).toBe("৳12,34,567.89");
  });
  it("custom currency symbol and negative whole-taka amounts", () => {
    expect(formatMoney(250050, "$")).toBe("$2,500.50");
    expect(formatMoney(-15000)).toBe("৳-150");
  });
  it("discountPercent rounds and rejects non-discounts", () => {
    expect(discountPercent(99900, 100000)).toBe(0);
    expect(discountPercent(50000, 100000)).toBe(50);
    expect(discountPercent(100, null)).toBeNull();
    expect(discountPercent(100, undefined)).toBeNull();
    expect(discountPercent(200, 100)).toBeNull();
    expect(discountPercent(100, 0)).toBeNull();
  });
});

const optionsCfg: ShippingConfig = { ...DEFAULT_SHIPPING, mode: "options", freeDeliveryMin: 0 };

describe("shipping edges", () => {
  it("free-delivery threshold is inclusive; 0 disables it", () => {
    const cfg = { ...DEFAULT_SHIPPING, freeDeliveryMin: 200000 };
    expect(shippingCharge(cfg, { subtotal: 199999, district: "Dhaka" })).toBe(6000);
    expect(shippingCharge(cfg, { subtotal: 200000, district: "Dhaka" })).toBe(0);
    expect(shippingCharge({ ...cfg, freeDeliveryMin: 0 }, { subtotal: 99999999, district: "Dhaka" })).toBe(6000);
  });
  it("options mode: unknown option falls back for display, strict rejects it", () => {
    expect(shippingCharge(optionsCfg, { subtotal: 100, optionId: "nope" })).toBe(6000);
    expect(shippingChargeStrict(optionsCfg, { subtotal: 100, optionId: "nope" }).ok).toBe(false);
    expect(shippingChargeStrict(optionsCfg, { subtotal: 100 }).ok).toBe(false);
    expect(shippingChargeStrict(optionsCfg, { subtotal: 100, optionId: "outside-dhaka" }))
      .toEqual({ ok: true, charge: 12000, district: null });
  });
  it("empty options list falls back to defaultCharge", () => {
    expect(shippingCharge({ ...optionsCfg, options: [] }, { subtotal: 100 })).toBe(DEFAULT_SHIPPING.defaultCharge);
  });
  it("district normalisation: case/space-insensitive, known-list fallback, unknown null", () => {
    expect(normalizeDistrictName(DEFAULT_SHIPPING, " dhaka ")).toBe("Dhaka");
    expect(normalizeDistrictName(DEFAULT_SHIPPING, "Khulna", ["Khulna", "Barishal"])).toBe("Khulna");
    expect(normalizeDistrictName(DEFAULT_SHIPPING, "khulna", ["Khulna"])).toBe("Khulna");
    expect(normalizeDistrictName(DEFAULT_SHIPPING, "Nowhere", ["Khulna"])).toBeNull();
    expect(normalizeDistrictName(DEFAULT_SHIPPING, "")).toBeNull();
    expect(normalizeDistrictName(DEFAULT_SHIPPING, undefined)).toBeNull();
  });
  it("strict: known district without a charge uses default; district disabled skips validation", () => {
    expect(shippingChargeStrict(DEFAULT_SHIPPING, { subtotal: 100, district: "khulna", knownDistricts: ["Khulna"] }))
      .toEqual({ ok: true, charge: DEFAULT_SHIPPING.defaultCharge, district: "Khulna" });
    const off = { ...DEFAULT_SHIPPING, districtEnabled: false };
    expect(shippingChargeStrict(off, { subtotal: 100, district: "Nowhere" }).ok).toBe(true);
  });
  it("validateShippingConfig rejects malformed bridge/settings payloads", () => {
    expect(validateShippingConfig(DEFAULT_SHIPPING)).toEqual(DEFAULT_SHIPPING);
    expect(validateShippingConfig(null)).toBeNull();
    expect(validateShippingConfig([])).toBeNull();
    expect(validateShippingConfig({ ...DEFAULT_SHIPPING, mode: "flat" })).toBeNull();
    expect(validateShippingConfig({ ...optionsCfg, options: [] })).toBeNull();
    expect(validateShippingConfig({ ...DEFAULT_SHIPPING, defaultCharge: -1 })).toBeNull();
    expect(validateShippingConfig({ ...DEFAULT_SHIPPING, defaultCharge: 60.5 })).toBeNull();
    expect(validateShippingConfig({ ...DEFAULT_SHIPPING, districtCharges: { Dhaka: "6000" } })).toBeNull();
    expect(validateShippingConfig({ ...DEFAULT_SHIPPING, districtEnabled: "yes" })).toBeNull();
    expect(validateShippingConfig({
      ...DEFAULT_SHIPPING,
      options: [{ id: "a", label: "A", charge: -100 }],
    })).toBeNull();
  });
  it("validateCurrency: ISO code + short symbol only", () => {
    expect(validateCurrency({ code: "BDT", symbol: "৳" })).toEqual({ code: "BDT", symbol: "৳" });
    expect(validateCurrency({ code: "bdt", symbol: "৳" })).toBeNull();
    expect(validateCurrency({ code: "BD", symbol: "৳" })).toBeNull();
    expect(validateCurrency({ code: "BDT", symbol: "  " })).toBeNull();
    expect(validateCurrency({ code: "BDT", symbol: "123456789" })).toBeNull();
    expect(validateCurrency("BDT")).toBeNull();
  });
});

const coupon = (over: Partial<CouponRule> = {}): CouponRule => ({
  code: "EID10", type: "percent", value: 10, minSubtotal: 0, maxDiscount: null,
  active: true, startsAt: null, endsAt: null, usageLimit: null, usedCount: 0, ...over,
});

describe("coupon edges", () => {
  const now = new Date("2026-12-11T12:00:00Z");
  it("start/end boundaries are inclusive", () => {
    expect(couponDiscount(coupon({ startsAt: now }), 100000, now)).toEqual({ ok: true, discount: 10000 });
    expect(couponDiscount(coupon({ endsAt: now }), 100000, now)).toEqual({ ok: true, discount: 10000 });
    expect(couponDiscount(coupon({ startsAt: new Date(now.getTime() + 1) }), 100000, now).ok).toBe(false);
    expect(couponDiscount(coupon({ endsAt: new Date(now.getTime() - 1) }), 100000, now).ok).toBe(false);
  });
  it("percent floors to whole poisha; min-subtotal boundary passes", () => {
    expect(couponDiscount(coupon({ value: 33 }), 999, now)).toEqual({ ok: true, discount: 329 });
    expect(couponDiscount(coupon({ minSubtotal: 1000 }), 1000, now).ok).toBe(true);
    expect(couponDiscount(coupon({ minSubtotal: 1000 }), 999, now).ok).toBe(false);
  });
  it("usage limit: last use passes, exhausted fails, null is unlimited", () => {
    expect(couponDiscount(coupon({ usageLimit: 5, usedCount: 4 }), 1000, now).ok).toBe(true);
    expect(couponDiscount(coupon({ usageLimit: 5, usedCount: 5 }), 1000, now).ok).toBe(false);
    expect(couponDiscount(coupon({ usageLimit: null, usedCount: 999999 }), 1000, now).ok).toBe(true);
  });
  it("corrupt values never raise the price (clamp [0, subtotal])", () => {
    expect(couponDiscount(coupon({ type: "fixed", value: -5000 }), 100000, now)).toEqual({ ok: true, discount: 0 });
    expect(couponDiscount(coupon({ maxDiscount: -1 }), 100000, now)).toEqual({ ok: true, discount: 0 });
    expect(couponDiscount(coupon({ value: 100 }), 12345, now)).toEqual({ ok: true, discount: 12345 });
    expect(couponDiscount(coupon({ type: "fixed", value: 5000 }), 0, now)).toEqual({ ok: true, discount: 0 });
  });
  it("validateCouponRule accepts a complete valid rule", () => {
    expect(validateCouponRule({
      code: "EID10", type: "percent", value: 10, minSubtotal: 50000,
      maxDiscount: 20000, usageLimit: 100,
      startsAt: new Date("2026-12-01"), endsAt: new Date("2026-12-31"),
    })).toBeNull();
    expect(validateCouponRule({
      code: "  ", type: "fixed", value: 100, minSubtotal: 0, maxDiscount: null, usageLimit: null,
    })).not.toBeNull();
    expect(validateCouponRule({
      code: "X", type: "fixed", value: 100, minSubtotal: 0, maxDiscount: null, usageLimit: 0,
    })).not.toBeNull();
  });
});

describe("slug edges", () => {
  it("ascii names, punctuation runs and trimming", () => {
    expect(slugify("  Eid Collection 2026! ")).toBe("eid-collection-2026");
    expect(slugify("Saree -- Jamdani__Silk")).toBe("saree-jamdani-silk");
    expect(slugify("T-Shirt (XL)")).toBe("t-shirt-xl");
  });
  it("Bangla/emoji-only names get a stable, distinct hash slug (never random)", () => {
    const a = slugify("শাড়ি");
    expect(a).toMatch(/^item-[a-z0-9]+$/);
    expect(slugify("শাড়ি")).toBe(a);
    expect(slugify("  শাড়ি  ")).toBe(a);
    expect(slugify("পাঞ্জাবি")).not.toBe(a);
    expect(slugify("🎉🎉")).toMatch(/^item-/);
    expect(stableHash("শাড়ি")).toBe(stableHash("শাড়ি"));
    expect(stableHash("a")).not.toBe(stableHash("b"));
  });
});

const ALL_EVENTS: TrackEventName[] = ["PageView", "ViewContent", "AddToCart", "InitiateCheckout", "Purchase", "Search"];

describe("tracking switch edges", () => {
  it("standalone sends every event; connected suppresses only Purchase", () => {
    for (const name of ALL_EVENTS) {
      expect(shouldSendEvent(name, false)).toBe(true);
      expect(shouldSendEvent(name, true)).toBe(name !== "Purchase");
    }
  });
  it("content_id is SKU, falling back to external id, else dropped", () => {
    expect(contentId({ sku: " SKU-1 ", externalId: "ext" })).toBe("SKU-1");
    expect(contentId({ sku: "  ", externalId: " ext " })).toBe("ext");
    expect(contentId({ sku: null, externalId: null })).toBe("");
    const ev = buildTrackEvent("ViewContent", [
      { sku: "A", pricePoisha: 150050, qty: 2 },
      { sku: null, externalId: null, pricePoisha: 99900 },
      { externalId: "B", pricePoisha: 50000 },
    ], "BDT", "evt-1");
    expect(ev.contentIds).toEqual(["A", "B"]);
    expect(ev.value).toBe(3501);
    expect(ev.numItems).toBe(3);
    expect(ev.eventId).toBe("evt-1");
    expect(ev.contents[0]).toMatchObject({ id: "A", quantity: 2, item_price: 1500.5 });
  });
  it("empty item list builds a zero-value event (PageView/Search shape)", () => {
    const ev = buildTrackEvent("Search", [], "BDT", "evt-2");
    expect(ev).toMatchObject({ contentIds: [], value: 0, numItems: 0 });
  });
  it("platform name maps cover every event; TikTok Purchase is CompletePayment", () => {
    for (const name of ALL_EVENTS) {
      expect(GA4_EVENT_NAMES[name]).toBeTruthy();
      expect(TIKTOK_EVENT_NAMES[name]).toBeTruthy();
    }
    expect(TIKTOK_EVENT_NAMES.Purchase).toBe("CompletePayment");
    expect(GA4_EVENT_NAMES.InitiateCheckout).toBe("begin_checkout");
  });
  it("Purchase id is deterministic; eligibility excludes dead orders", () => {
    expect(purchaseEventId("FS-ABC")).toBe(purchaseEventId("FS-ABC"));
    for (const s of ["pending", "confirmed", "processing", "on_hold", "shipped", "delivered", "completed"])
      expect(isPurchaseEligible(s)).toBe(true);
    for (const s of ["cancelled", "returned", "refunded", "", "bogus"])
      expect(isPurchaseEligible(s)).toBe(false);
  });
  it("attribution allowlist drops unknown keys and caps length", () => {
    const out = pickAttribution({
      fbp: "fb.1", fbclid: "click", utm_campaign: "eid",
      evil: "x", phone: "01700000000", gclid: "g".repeat(600),
    });
    expect(out).toEqual({ fbp: "fb.1", fbclid: "click", utm_campaign: "eid", gclid: "g".repeat(512) });
    expect(pickAttribution({})).toEqual({});
  });
});

describe("report edges", () => {
  it("summariseOrders: since boundary inclusive, dead statuses excluded", () => {
    const since = new Date("2026-12-11T00:00:00Z");
    const orders = [
      { total: 1000, status: "delivered", createdAt: since },
      { total: 2000, status: "pending", createdAt: new Date("2026-12-11T10:00:00Z") },
      { total: 4000, status: "cancelled", createdAt: new Date("2026-12-11T10:00:00Z") },
      { total: 8000, status: "refunded", createdAt: new Date("2026-12-11T10:00:00Z") },
      { total: 16000, status: "delivered", createdAt: new Date("2026-12-10T23:59:59Z") },
    ];
    expect(summariseOrders(orders, since)).toEqual({ orders: 2, revenue: 3000 });
    expect(summariseOrders([], since)).toEqual({ orders: 0, revenue: 0 });
  });
  it("Dhaka day start at exact midnight and just before", () => {
    // 2026-12-11T18:00:00Z is exactly 2026-12-12 00:00 in Asia/Dhaka (UTC+6).
    expect(dhakaDayStart(new Date("2026-12-11T18:00:00Z")).toISOString()).toBe("2026-12-11T18:00:00.000Z");
    expect(dhakaDayStart(new Date("2026-12-11T17:59:59Z")).toISOString()).toBe("2026-12-10T18:00:00.000Z");
    const w = reportWindows(new Date("2026-12-11T12:00:00Z"));
    expect(w.week.getTime()).toBe(w.today.getTime() - 6 * 864e5);
    expect(w.month.getTime()).toBe(w.today.getTime() - 29 * 864e5);
  });
  it("topProducts aggregates by SKU, honours limit, skips dead statuses", () => {
    const items = [
      { name: "Saree", sku: "S1", qty: 2, price: 1000, status: "delivered" },
      { name: "Saree", sku: "S1", qty: 3, price: 1000, status: "confirmed" },
      { name: "Panjabi", sku: "P1", qty: 4, price: 2000, status: "returned" },
      { name: "Kurti", sku: "K1", qty: 1, price: 3000 },
    ];
    expect(topProducts(items)).toEqual([
      { name: "Saree", sku: "S1", qty: 5, revenue: 5000 },
      { name: "Kurti", sku: "K1", qty: 1, revenue: 3000 },
    ]);
    expect(topProducts(items, 1)).toHaveLength(1);
    expect(topProducts([])).toEqual([]);
  });
  it("toCsv quotes, escapes and neutralises formula injection", () => {
    expect(toCsv([])).toBe("");
    const csv = toCsv([
      { name: 'A "quoted", name', phone: "+8801700000000", note: "=SUM(A1:A2)" },
      { name: "plain", phone: "01700000000", note: "  @handle" },
    ]);
    const lines = csv.split("\n");
    expect(lines[0]).toBe("name,phone,note");
    expect(lines[1]).toBe('"A ""quoted"", name","\'+8801700000000","\'=SUM(A1:A2)"');
    expect(lines[2]).toBe('"plain","01700000000","\'  @handle"');
  });
});

describe("docs vs code guards (audit O2/O3/O8/O10)", () => {
  const read = (rel: string) => readFileSync(path.join(process.cwd(), rel), "utf8");
  const gettingStarted = read("docs/getting-started.md");
  const updating = read("docs/updating.md");
  const readme = read("README.md");

  it("cron secret is documented header-only, never as a usable ?secret= URL", () => {
    expect(gettingStarted).toContain("Authorization: Bearer <CRON_SECRET>");
    expect(gettingStarted).not.toContain("/api/cron/outbox?secret=");
    expect(readme).not.toContain("outbox?secret=");
  });
  it("Node floor is 24 with 26 recommended, consistently", () => {
    for (const doc of [gettingStarted, readme]) {
      expect(doc).toContain("24");
      expect(doc).not.toContain("Node version:** 26 or newer");
      expect(doc).not.toContain("Install Node.js 26+");
    }
  });
  it("auto-migrate is the documented update path (no mandatory pre-migrate)", () => {
    expect(gettingStarted).toContain("apply automatically on the first");
    expect(updating).toContain("Migrations run");
    expect(updating).not.toContain("Always migrate **before** starting the new version");
  });
  it("backup guidance uses a consistent dump and a restore drill", () => {
    expect(updating).toContain("--single-transaction");
    expect(updating).toContain("Backup and restore drill");
    expect(updating).toContain("not** a backup");
  });
  it("utf8mb4 and version/sizing guidance are documented", () => {
    expect(gettingStarted).toContain("utf8mb4_unicode_ci");
    expect(gettingStarted).toContain("Sizing and limits");
    expect(readme).toContain("0.2.0");
    expect(readme).toContain("Meta CAPI only");
  });
});
