import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  canTransitionWithPayment, coupledPaymentStatus, paymentStatusLabel,
  transitionRequiresManager, unpaidManualBlock,
} from "@/commerce/order-status";
import { canonicalOrderPayload } from "@/commerce/checkout";
import {
  DEFAULT_SHIPPING, parseDistrictChargesStrict, validateShippingConfig,
  validateShippingConfigDetailed,
} from "@/commerce/shipping";
import { DISTRICTS } from "@/features/checkout/districts";
import { manualAutoDelivery } from "@/commerce/manual-order";
import { canRemoveDemoRow, isFakeGatewayAccount } from "@/commerce/demo";
import { summariseOrders, topProducts } from "@/commerce/report";
import {
  isPurchaseEventName, purchaseSuppressed, sanitizeTrackingUrl, shouldSendEvent,
} from "@/bridge/tracking";
import {
  createOrderAccessToken, orderAccessClaimPath, verifyOrderAccessToken,
  ORDER_ACCESS_TTL_MS,
} from "@/server/orders/order-access";
import { formatOrderNumber, normalizeOrderPrefix } from "@/commerce/order-number";

const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

describe("1. refund_due + ship/deliver gate", () => {
  it("cancelling a paid (or pending-verification) order owes a refund", () => {
    expect(coupledPaymentStatus("cancelled", "manual", "paid")).toBe("refund_due");
    expect(coupledPaymentStatus("cancelled", "manual", "pending_verification")).toBe("refund_due");
    expect(coupledPaymentStatus("cancelled", "cod", "unpaid")).toBeNull();
    expect(coupledPaymentStatus("refunded", "manual", "refund_due")).toBe("refunded");
    expect(paymentStatusLabel("refund_due")).toBe("Refund due");
  });
  it("cancelled -> refunded only closes a refund_due payment", () => {
    expect(canTransitionWithPayment("cancelled", "refunded", "refund_due")).toBe(true);
    expect(canTransitionWithPayment("cancelled", "refunded", "paid")).toBe(false);
    expect(canTransitionWithPayment("cancelled", "confirmed", "refund_due")).toBe(false);
  });
  it("unpaid manual cannot ship/deliver without explicit override; COD can", () => {
    for (const to of ["shipped", "delivered", "completed"])
      for (const ps of ["unpaid", "pending_verification", "rejected", "refund_due"])
        expect(unpaidManualBlock(to, "manual", ps)).toBeTruthy();
    expect(unpaidManualBlock("shipped", "manual", "paid")).toBeNull();
    expect(unpaidManualBlock("shipped", "manual", "unpaid", true)).toBeNull();
    expect(unpaidManualBlock("shipped", "cod", "unpaid")).toBeNull();
    expect(unpaidManualBlock("confirmed", "manual", "unpaid")).toBeNull();
  });
  it("transition service + verdict wire the gates", () => {
    const t = src("src/server/orders/transition.ts");
    expect(t).toContain("unpaidManualBlock");
    expect(t).toContain('verdict === "refunded"');
    expect(t).toContain('current !== "refund_due"');
  });
});

describe("2. order access token expiry + pixel leak", () => {
  it("expires; legacy non-expiring tokens are rejected", () => {
    vi.stubEnv("APP_SECRET", "test-secret-for-order-token-0123456789");
    const now = Date.now();
    const token = createOrderAccessToken("261212-0001", "01712345678", now);
    expect(verifyOrderAccessToken("261212-0001", "01712345678", token, now)).toBe(true);
    expect(verifyOrderAccessToken("261212-0001", "01712345678", token,
      now + ORDER_ACCESS_TTL_MS + 1000)).toBe(false);
    expect(verifyOrderAccessToken("261212-0001", "01712345678",
      "legacyv1tokenwithoutexpiry", now)).toBe(false);
    expect(orderAccessClaimPath("261212-0001", token)).toContain("/api/order-access/claim?");
  });
  it("tracking URLs strip token/phone; pixels scrub before init", () => {
    expect(sanitizeTrackingUrl("https://shop.example/order/261212-0001?t=secret&utm_source=x"))
      .toBe("https://shop.example/order/261212-0001?utm_source=x");
    expect(sanitizeTrackingUrl("/orders?number=1&phone=01712345678")).toBe("/orders?number=1");
    const pixels = src("src/components/storefront/TrackingPixels.tsx");
    expect(pixels.indexOf("replaceState")).toBeLessThan(pixels.indexOf("fbq('init'"));
    const claim = src("src/server/orders/order-access.ts");
    expect(claim).toContain("HttpOnly");
    expect(src("src/app/api/order-access/claim/route.ts")).not.toContain("Response.redirect(");
    expect(src("src/app/(storefront)/order/[number]/page.tsx"))
      .toContain("orderAccessCookieName");
  });
});

describe("3. Purchase suppression when EcoMate connected", () => {
  it("any alias, any owner stamp, while connected", () => {
    for (const name of ["Purchase", "purchase", "CompletePayment", "complete_payment"]) {
      expect(isPurchaseEventName(name)).toBe(true);
      expect(shouldSendEvent(name, true)).toBe(false);
      expect(shouldSendEvent(name, false)).toBe(true);
    }
    expect(purchaseSuppressed(true, "starter")).toBe(true);
    expect(purchaseSuppressed(true, null)).toBe(true);
    expect(purchaseSuppressed(false, "ecomate")).toBe(true);
    expect(purchaseSuppressed(false, "starter")).toBe(false);
    expect(shouldSendEvent("AddToCart", true)).toBe(true);
  });
  it("client cannot downgrade connected state; webhook purchase topics refused", () => {
    expect(src("src/components/storefront/track.ts"))
      .toContain("opts.ecomateConnected || ctx?.ecomateConnected");
    expect(src("src/bridge/outbound.ts")).toContain("/purchase/i.test(topic)");
    expect(src("src/app/api/tracking/route.ts")).toContain("isPurchaseEventName");
  });
});

describe("4. demo gateways / orders / removal", () => {
  it("fake placeholder accounts are recognised", () => {
    expect(isFakeGatewayAccount("01XXXXXXXXX")).toBe(true);
    expect(isFakeGatewayAccount("")).toBe(true);
    expect(isFakeGatewayAccount("01712345678")).toBe(false);
  });
  it("seed disables demo gateways; checkout/place-order exclude them", () => {
    expect(src("src/server/demo/seed-demo.ts")).toContain("Demo gateways are DISABLED");
    expect(src("src/app/(storefront)/checkout/page.tsx")).toContain("is_demo=0");
    expect(src("src/server/orders/place-order.ts")).toContain("is_demo = 0");
    expect(src("src/server/orders/place-order.ts")).toContain("isFakeGatewayAccount");
  });
  it("demo orders excluded from bridge sync and reports", () => {
    const out = src("src/bridge/outbound.ts");
    expect(out).toContain("is_demo = 0");
    expect(out).toContain("demo order excluded from bridge sync");
    expect(src("src/app/admin/(panel)/reports/page.tsx")).toContain("is_demo = 0");
    const since = new Date(0);
    expect(summariseOrders([
      { total: 1000, status: "delivered", createdAt: new Date(), isDemo: true },
      { total: 2000, status: "delivered", createdAt: new Date() },
    ], since)).toEqual({ orders: 1, revenue: 2000 });
    expect(topProducts([
      { name: "Demo", sku: "D1", qty: 9, price: 100, isDemo: true },
      { name: "Real", sku: "R1", qty: 1, price: 100 },
    ]).map((p) => p.sku)).toEqual(["R1"]);
  });
  it("removal skips rows referenced by real data, transactionally", () => {
    expect(canRemoveDemoRow({})).toBe(true);
    expect(canRemoveDemoRow({ realOrders: 1 })).toBe(false);
    expect(canRemoveDemoRow({ realProducts: 1 })).toBe(false);
    expect(canRemoveDemoRow({ usedCount: 1 })).toBe(false);
    expect(canRemoveDemoRow({ hasUser: true })).toBe(false);
    const actions = src("src/server/admin/actions.ts");
    const removal = actions.slice(actions.indexOf("export async function removeDemoData"));
    expect(removal).toContain("db.transaction");
    expect(removal).toContain("canRemoveDemoRow");
  });
  it("setup checklist counts only real gateway/product", () => {
    const dash = src("src/app/admin/(panel)/page.tsx");
    expect(dash).toContain("isFakeGatewayAccount(g.accountNumber)");
    expect(dash).toContain("hasProduct: realProductCount > 0");
  });
});

describe("5. shipping config validation fail-loud", () => {
  const known = { knownDistricts: DISTRICTS };
  it("rejects unknown/non-canonical districts, dup ids, negative charges", () => {
    expect(validateShippingConfigDetailed(
      { ...DEFAULT_SHIPPING, districtCharges: { Atlantis: 6000 } }, known).ok).toBe(false);
    expect(validateShippingConfigDetailed(
      { ...DEFAULT_SHIPPING, districtCharges: { dhaka: 6000 } }, known).ok).toBe(false);
    expect(validateShippingConfigDetailed(
      { ...DEFAULT_SHIPPING, districtCharges: { "Dhaka ": 6000 } }, known).ok).toBe(false);
    expect(validateShippingConfigDetailed({ ...DEFAULT_SHIPPING, options: [
      { id: "a", label: "A", charge: 100 }, { id: "a", label: "B", charge: 200 },
    ] }, known).ok).toBe(false);
    expect(validateShippingConfigDetailed(
      { ...DEFAULT_SHIPPING, districtCharges: { Dhaka: -1 } }, known).ok).toBe(false);
    expect(validateShippingConfigDetailed(
      { ...DEFAULT_SHIPPING, defaultCharge: -5 }, known).ok).toBe(false);
    expect(validateShippingConfigDetailed(DEFAULT_SHIPPING, known).ok).toBe(true);
    // duplicate district case-variants rejected even without whitelist
    expect(validateShippingConfig(
      { ...DEFAULT_SHIPPING, districtCharges: { Dhaka: 1, dhaka: 2 } })).toBeNull();
  });
  it("strict district form parsing canonicalises and errors loudly", () => {
    expect(parseDistrictChargesStrict(["dhaka"], ["60"], DISTRICTS))
      .toEqual({ ok: true, charges: { Dhaka: 6000 } });
    expect(parseDistrictChargesStrict(["Atlantis"], ["60"], DISTRICTS).ok).toBe(false);
    expect(parseDistrictChargesStrict(["Dhaka"], ["-60"], DISTRICTS).ok).toBe(false);
    expect(parseDistrictChargesStrict(["Dhaka", "dhaka"], ["60", "70"], DISTRICTS).ok).toBe(false);
    expect(parseDistrictChargesStrict(["Dhaka"], [""], DISTRICTS).ok).toBe(false);
    expect(parseDistrictChargesStrict(["", ""], ["", ""], DISTRICTS))
      .toEqual({ ok: true, charges: {} });
  });
  it("save paths use the strict validator", () => {
    expect(src("src/server/admin/actions.ts")).toContain("parseDistrictChargesStrict");
    expect(src("src/server/admin/actions.ts")).toContain("validateShippingConfigDetailed");
    expect(src("src/bridge/handler.ts")).toContain("validateShippingConfigDetailed");
  });
});

describe("6. idempotency payload hash", () => {
  const base = {
    name: "A", phone: "+8801712345678", addressLine: "House 1",
    paymentMethod: "cod", items: [{ variantId: "v1", qty: 1 }, { variantId: "v2", qty: 2 }],
  };
  it("canonical form is order-insensitive but payload-sensitive", () => {
    expect(canonicalOrderPayload(base)).toBe(canonicalOrderPayload({
      ...base, items: [{ variantId: "v2", qty: 1 }, { variantId: "v1", qty: 1 }, { variantId: "v2", qty: 1 }],
    }));
    expect(canonicalOrderPayload(base)).not.toBe(canonicalOrderPayload({
      ...base, items: [{ variantId: "v1", qty: 2 }],
    }));
    expect(canonicalOrderPayload(base)).not.toBe(canonicalOrderPayload({
      ...base, addressLine: "House 2",
    }));
    expect(canonicalOrderPayload(base)).not.toBe(canonicalOrderPayload({
      ...base, couponCode: "WELCOME10",
    }));
  });
  it("place-order 409s on hash mismatch", () => {
    const place = src("src/server/orders/place-order.ts");
    expect(place).toContain("_idem_hash");
    expect(place).toContain("different order");
    expect(place).toContain("status: 409");
  });
});

describe("7. zero-price variant rejected", () => {
  it("checkout, admin save and bridge save all reject", () => {
    expect(src("src/server/orders/place-order.ts")).toContain("Number(v.price) <= 0");
    expect(src("src/server/admin/actions.ts")).toContain("zero-price variants cannot be saved");
    expect(src("src/bridge/handler.ts")).toContain("price must be above 0");
  });
});

describe("8. manual free-delivery preview matches server", () => {
  it("manual discount does not count toward the threshold", () => {
    // Subtotal above free threshold, coupon small: server charges 0 even
    // though a big manual discount drops the payable below threshold.
    expect(manualAutoDelivery(DEFAULT_SHIPPING,
      { subtotal: 210000, couponDiscount: 0, district: "Dhaka" })).toBe(0);
    // Coupon dropping below threshold charges, as the server does.
    expect(manualAutoDelivery(DEFAULT_SHIPPING,
      { subtotal: 210000, couponDiscount: 20000, district: "Dhaka" })).toBe(6000);
    expect(src("src/components/admin/ManualOrderForm.tsx")).toContain("manualAutoDelivery");
  });
});

describe("9. staff cannot cancel/refund", () => {
  it("manager-only targets", () => {
    expect(transitionRequiresManager("cancelled")).toBe(true);
    expect(transitionRequiresManager("refunded")).toBe(true);
    expect(transitionRequiresManager("shipped")).toBe(false);
    expect(transitionRequiresManager("returned")).toBe(false);
    const t = src("src/server/orders/transition.ts");
    expect(t).toContain('opts.actorRole === "staff"');
    expect(t).toContain("status: 403");
  });
});

describe("settings prefix NONE", () => {
  it("literal NONE means no prefix everywhere", () => {
    expect(normalizeOrderPrefix("NONE")).toBe("");
    expect(normalizeOrderPrefix("none")).toBe("");
    expect(formatOrderNumber("NONE", "261212", 1)).toBe("261212-0001");
    expect(formatOrderNumber("EF", "261212", 1)).toBe("EF-261212-0001");
  });
});
