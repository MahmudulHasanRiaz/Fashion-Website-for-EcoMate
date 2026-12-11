import { describe, expect, it } from "vitest";
import { priceToPoisha, poishaToPrice, signDelivery, verifyDelivery, bearerOk } from "@/bridge/crypto";
import { manifest } from "@/bridge/config";
import { buildTrackEvent, shouldSendEvent, pickAttribution } from "@/bridge/tracking";

describe("bridge signing (protocol §2)", () => {
  const secret = "test-secret";
  it("accepts valid signature, rejects tampered/wrong-secret/stale/missing", () => {
    const ts = 1_700_000_000; const body = JSON.stringify({ id: "o1" });
    const sig = signDelivery(secret, "d1", ts, body);
    expect(verifyDelivery(secret, { signature: sig, deliveryId: "d1", timestamp: String(ts) }, body, ts)).toBe("ok");
    expect(verifyDelivery(secret, { signature: sig, deliveryId: "d1", timestamp: String(ts) }, body + "x", ts)).toBe("bad-signature");
    expect(verifyDelivery("other", { signature: sig, deliveryId: "d1", timestamp: String(ts) }, body, ts)).toBe("bad-signature");
    expect(verifyDelivery(secret, { signature: sig, deliveryId: "d1", timestamp: String(ts) }, body, ts + 301)).toBe("stale-timestamp");
    expect(verifyDelivery(secret, { deliveryId: "d1", timestamp: String(ts) }, body, ts)).toBe("missing-signature");
    expect(verifyDelivery(null, { signature: sig, deliveryId: "d1", timestamp: String(ts) }, body, ts)).toBe("no-secret-configured");
  });
  it("bearer key check is exact", () => {
    expect(bearerOk("Bearer abc", "abc")).toBe(true);
    expect(bearerOk("Bearer abx", "abc")).toBe(false);
    expect(bearerOk(null, "abc")).toBe(false);
  });
  it("money: price strings to integer poisha", () => {
    expect(priceToPoisha("250.00")).toBe(25000);
    expect(priceToPoisha("99.9")).toBe(9990);
    expect(poishaToPrice(145000)).toBe("1450.00");
  });
});
describe("manifest", () => {
  it("declares combos false, on-hold opt-in, faithful stock", () => {
    const m = manifest("bridge-store-x", "Shop");
    expect(m.bridge).toBe("ecomate-bridge/1.0");
    expect(m.capabilities.combos).toBe(false);
    expect(m.capabilities.orderStatusUpdateTargets).toContain("on-hold");
    expect(m.capabilities.stockStatusFidelity).toBe("faithful");
  });
});
describe("tracking switch", () => {
  it("Purchase suppressed only when EcoMate-connected", () => {
    expect(shouldSendEvent("Purchase", true)).toBe(false);
    expect(shouldSendEvent("Purchase", false)).toBe(true);
    expect(shouldSendEvent("AddToCart", true)).toBe(true);
    expect(shouldSendEvent("InitiateCheckout", true)).toBe(true);
  });
  it("content_id = SKU, fallback external id", () => {
    const ev = buildTrackEvent("ViewContent", [{ sku: "SKU-1", pricePoisha: 25000, qty: 2 }, { externalId: "ext-9", pricePoisha: 10000 }], "BDT", "e1");
    expect(ev.contentIds).toEqual(["SKU-1", "ext-9"]);
    expect(ev.value).toBe(600);
  });
  it("attribution picks only known keys", () => {
    expect(pickAttribution({ fbp: "a", ttclid: "b", evil: "c" })).toEqual({ fbp: "a", ttclid: "b" });
  });
});
