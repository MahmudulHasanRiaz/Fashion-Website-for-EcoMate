import { describe, expect, it } from "vitest";
import { DEFAULT_SHIPPING, freeDeliveryThreshold, lowestFreeThreshold, shippingCharge, validateShippingConfig, type ShippingConfig } from "@/commerce/shipping";
import { deliverySummaryLines, orderEtaText } from "@/features/checkout/ux";
import { normalizeCheckoutFieldOrder } from "@/features/checkout/field-order";

const fmt = (p: number) => `৳${p / 100}`;
const custom: ShippingConfig = {
  ...DEFAULT_SHIPPING, mode: "auto_district",
  districtCharges: { Chattogram: 8000 }, districtLabels: { Chattogram: "Port City" },
  districtEtas: { Chattogram: { min: 12, max: 24, unit: "hours" } },
  districtFreeMins: { Chattogram: 300000 },
  defaultCharge: 15000, defaultEta: { min: 3, max: 5, unit: "days" },
  otherAreaLabel: "Rest of country", freeDeliveryMin: 0,
};

describe("delivery info follows admin settings", () => {
  it("lines use configured area/charge/ETA/free, no hardcoded Dhaka", () => {
    const lines = deliverySummaryLines(custom, { format: fmt });
    expect(lines.join(" ")).toContain("Port City: ৳80 · 12–24 hours");
    expect(lines.join(" ")).toContain("Rest of country: ৳150 · 3–5 days");
    expect(lines.join(" ")).toContain("Free delivery on orders over ৳3000");
    expect(lines.join(" ")).not.toContain("Dhaka");
  });
  it("no free delivery configured hides free claim everywhere", () => {
    const none = { ...custom, districtFreeMins: {}, freeDeliveryMin: 0 };
    expect(lowestFreeThreshold(none)).toBe(0);
    expect(deliverySummaryLines(none, { format: fmt }).join(" ")).not.toContain("Free delivery");
  });
  it("per-area free threshold drives charge", () => {
    expect(freeDeliveryThreshold(custom, { district: "Chattogram" })).toBe(300000);
    expect(shippingCharge(custom, { subtotal: 300000, district: "Chattogram" })).toBe(0);
    expect(shippingCharge(custom, { subtotal: 300000, district: "Khulna" })).toBe(15000);
  });
  it("order ETA uses configured area ETA", () => {
    expect(orderEtaText("confirmed", "Chattogram", "2026-12-11T00:00:00Z", custom))
      .toContain("12–24 hours");
    expect(orderEtaText("shipped", "Khulna", "2026-12-11T00:00:00Z", custom))
      .toContain("3–5 days");
  });
  it("validate keeps eta/free/label, defaults old configs", () => {
    const v = validateShippingConfig(custom);
    expect(v?.districtEtas.Chattogram?.unit).toBe("hours");
    const old = validateShippingConfig({ mode: "auto_district", options: [], districtCharges: {},
      defaultCharge: 100, freeDeliveryMin: 0, districtEnabled: true, districtRequired: true,
      thanaEnabled: true, thanaRequired: false });
    expect(old?.defaultEta).toEqual({ min: 2, max: 4, unit: "days" });
    expect(old?.otherAreaLabel).toBe("Other areas");
  });
  it("checkout field order normalises", () => {
    expect(normalizeCheckoutFieldOrder(["address", "phone", "bogus", "phone"]))
      .toEqual(["address", "phone", "name", "district", "thana"]);
    expect(normalizeCheckoutFieldOrder(null)[0]).toBe("phone");
  });
});
