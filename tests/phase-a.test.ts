import { afterEach, describe, expect, it, vi } from "vitest";
import {
  canQuickAdd, findVariant, firstInStockVariant, optionState,
} from "@/features/catalog/variant-selection";
import { isValidBdPhone, normalizePhone } from "@/lib/phone";
import { firstErrorField, validateCheckout } from "@/features/checkout/validation";
import { fetchJson, NETWORK_ERROR } from "@/lib/fetch-json";
import {
  DEMO_BLOCKS, DEMO_BRANDS, DEMO_CATEGORIES, DEMO_COUPON_CODE, DEMO_GATEWAYS,
  DEMO_PAGES, DEMO_PRODUCTS, DEMO_TAGS, DEMO_ZONES, planDemoSeed,
  type ExistingDemoKeys,
} from "@/server/demo/seed-demo";

const variants = [
  { id: "v1", size: "S", colour: "Red", stockQty: 5, stockStatus: "in_stock" },
  { id: "v2", size: "M", colour: "Red", stockQty: 0, stockStatus: "out_of_stock" },
  { id: "v3", size: "M", colour: "Teal", stockQty: 3, stockStatus: "in_stock" },
];

describe("variant selection", () => {
  it("never falls back to a different variant for a non-existent combination", () => {
    expect(findVariant(variants, "S", "Teal")).toBeNull();
    expect(findVariant(variants, "XL", "Red")).toBeNull();
    expect(findVariant(variants, "M", "Teal")?.id).toBe("v3");
  });
  it("marks options with no buyable variant as out of stock", () => {
    expect(optionState(variants, "size", "S")).toBe("available");
    expect(optionState(variants, "size", "M")).toBe("available"); // Teal M in stock
    expect(optionState(variants, "colour", "Red")).toBe("available"); // S Red in stock
    const allOut = variants.map((v) => ({ ...v, stockQty: 0, stockStatus: "out_of_stock" }));
    expect(optionState(allOut, "size", "S")).toBe("out-of-stock");
    expect(optionState(variants, "size", "XXL")).toBe("unavailable");
  });
  it("initial selection is the first in-stock variant", () => {
    expect(firstInStockVariant([variants[1]!, variants[2]!])?.id).toBe("v3");
    expect(firstInStockVariant([])).toBeNull();
  });
  it("quick-add only when there is exactly one variant", () => {
    expect(canQuickAdd(1)).toBe(true);
    expect(canQuickAdd(2)).toBe(false);
    expect(canQuickAdd(0)).toBe(false);
    expect(canQuickAdd(undefined)).toBe(false);
    expect(canQuickAdd(null)).toBe(false);
  });
});

describe("BD phone validation", () => {
  it("accepts local and +880 forms", () => {
    for (const p of ["01712345678", "+8801712345678", "8801712345678", "01312345678", "01912345678", "+880 1712-345678"])
      expect(isValidBdPhone(p), p).toBe(true);
  });
  it("rejects invalid numbers", () => {
    for (const p of ["", "0171234567", "017123456789", "01212345678", "01012345678", "0212345678", "+14155552671", "abcdefghijk"])
      expect(isValidBdPhone(p), p).toBe(false);
  });
  it("normalizes to +880 form", () => {
    expect(normalizePhone("01712345678")).toBe("+8801712345678");
    expect(normalizePhone("+8801712345678")).toBe("+8801712345678");
    expect(normalizePhone("8801712345678")).toBe("+8801712345678");
  });
});

describe("checkout validation", () => {
  const base = {
    name: "Fatema", phone: "01712345678", district: "Dhaka", thana: "Mirpur",
    address: "House 1, Road 2", districtRequired: true, thanaRequired: false,
    payment: "cod" as const, hasGateway: true, transactionId: "", senderNumber: "",
  };
  it("passes a valid COD checkout", () => {
    expect(validateCheckout(base)).toEqual({});
  });
  it("flags bad phone, missing district and missing address at their fields", () => {
    const errors = validateCheckout({ ...base, phone: "0123", district: "", address: " " });
    expect(errors.phone).toBeTruthy();
    expect(errors.district).toBeTruthy();
    expect(errors.address).toBeTruthy();
    expect(firstErrorField(errors)).toBe("phone");
  });
  it("requires transaction ID and valid sender for manual payment", () => {
    const errors = validateCheckout({ ...base, payment: "manual", senderNumber: "123" });
    expect(errors.transactionId).toBeTruthy();
    expect(errors.senderNumber).toBeTruthy();
    expect(validateCheckout({ ...base, payment: "manual", transactionId: "9HX7K2", senderNumber: "+8801712345678" })).toEqual({});
  });
});

describe("checkout error handling (fetchJson)", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("network failure becomes a friendly error, never a throw", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const res = await fetchJson("/api/checkout", { method: "POST" });
    expect(res).toEqual({ ok: false, status: 0, error: NETWORK_ERROR });
  });
  it("server error message is surfaced", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: "Coupon not found" }), { status: 400 }),
    ));
    const res = await fetchJson("/api/coupon", { method: "POST" });
    expect(res).toEqual({ ok: false, status: 400, error: "Coupon not found" });
  });
  it("non-JSON error body does not wedge the form", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>500</html>", { status: 500 })));
    const res = await fetchJson("/api/checkout", { method: "POST" });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("try again");
  });
  it("success returns parsed data", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ number: "FS-ABC" }), { status: 200 }),
    ));
    const res = await fetchJson<{ number: string }>("/api/checkout", { method: "POST" });
    expect(res).toEqual({ ok: true, status: 200, data: { number: "FS-ABC" } });
  });
});

function emptyExisting(): ExistingDemoKeys {
  return {
    categorySlugs: new Set(), brandSlugs: new Set(), tagSlugs: new Set(),
    productSlugs: new Set(), productSkus: new Set(), pageSlugs: new Set(),
    couponCodes: new Set(), gatewayNames: new Set(), zoneNames: new Set(),
    blockKeys: new Set(),
  };
}
function fullExisting(): ExistingDemoKeys {
  return {
    categorySlugs: new Set(DEMO_CATEGORIES.map(([s]) => s)),
    brandSlugs: new Set(DEMO_BRANDS.map(([s]) => s)),
    tagSlugs: new Set(DEMO_TAGS.map(([s]) => s)),
    productSlugs: new Set(DEMO_PRODUCTS.map((p) => p.slug)),
    productSkus: new Set(DEMO_PRODUCTS.map((p) => p.sku)),
    pageSlugs: new Set(DEMO_PAGES.map(([, s]) => s)),
    couponCodes: new Set([DEMO_COUPON_CODE]),
    gatewayNames: new Set(DEMO_GATEWAYS.map(([n]) => n)),
    zoneNames: new Set(DEMO_ZONES.map(([n]) => n)),
    blockKeys: new Set(DEMO_BLOCKS.map(([t, title]) => `${t}:${title}`)),
  };
}

describe("demo seed idempotency", () => {
  it("empty store inserts everything", () => {
    const plan = planDemoSeed(emptyExisting());
    expect(plan.nothingToDo).toBe(false);
    expect(plan.productsToInsert).toHaveLength(DEMO_PRODUCTS.length);
    expect(plan.insertCoupon).toBe(true);
  });
  it("second run inserts nothing", () => {
    const plan = planDemoSeed(fullExisting());
    expect(plan.nothingToDo).toBe(true);
    expect(plan.productsToInsert).toHaveLength(0);
    expect(plan.productsSkipped).toBe(DEMO_PRODUCTS.length);
  });
  it("real data with demo slugs is skipped, never overwritten", () => {
    const existing = emptyExisting();
    existing.categorySlugs.add("women"); // merchant's own Women category
    existing.productSlugs.add("cotton-kurti-floral"); // merchant product, same slug
    existing.pageSlugs.add("about"); // merchant's own About page
    existing.couponCodes.add(DEMO_COUPON_CODE);
    const plan = planDemoSeed(existing);
    expect(plan.categoriesToInsert.map(([s]) => s)).not.toContain("women");
    expect(plan.productsToInsert.map((p) => p.slug)).not.toContain("cotton-kurti-floral");
    expect(plan.pagesToInsert.map(([, s]) => s)).not.toContain("about");
    expect(plan.insertCoupon).toBe(false);
    // The rest of the demo catalogue still seeds.
    expect(plan.productsToInsert.length).toBe(DEMO_PRODUCTS.length - 1);
  });
});
