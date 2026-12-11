import { describe, expect, it } from "vitest";
import { DEFAULT_SHIPPING } from "@/commerce/shipping";
import { validateCheckout } from "@/features/checkout/validation";
import {
  deliverySummaryLines,
  initialVariantChoice,
  manualPaymentLabel,
  mergePrefill,
  parseDraft,
  priceRange,
  serializeDraft,
  whatsappHelpUrl,
  EMPTY_DRAFT,
} from "@/features/checkout/ux";

const fmt = (p: number) => `Tk${p / 100}`;

describe("delivery summary derives from settings", () => {
  it("auto_district: Dhaka vs outside + free threshold + COD", () => {
    const lines = deliverySummaryLines(DEFAULT_SHIPPING, { codEnabled: true, format: fmt });
    expect(lines[0]).toContain("Tk60 inside Dhaka");
    expect(lines[0]).toContain("Tk120 outside Dhaka");
    expect(lines.some((l) => l.includes("Free delivery") && l.includes("Tk2000"))).toBe(true);
    expect(lines.some((l) => l.includes("Cash on delivery"))).toBe(true);
    expect(lines.some((l) => l.includes("1–2 working days"))).toBe(true);
  });
  it("options mode lists configured options, caps long lists to a range", () => {
    const cfg = { ...DEFAULT_SHIPPING, mode: "options" as const, freeDeliveryMin: 0 };
    expect(deliverySummaryLines(cfg, { format: fmt })[0]).toBe(
      "Inside Dhaka Tk60 · Outside Dhaka Tk120",
    );
    const many = {
      ...cfg,
      options: [1, 2, 3, 4, 5].map((n) => ({ id: `o${n}`, label: `Zone ${n}`, charge: n * 1000 })),
    };
    expect(deliverySummaryLines(many, { format: fmt })[0]).toBe(
      "Delivery Tk10–Tk50 depending on area",
    );
  });
  it("no shipping config -> ETA/COD only, no invented charge", () => {
    const lines = deliverySummaryLines(undefined, { codEnabled: false, format: fmt });
    expect(lines).toHaveLength(1);
    expect(lines[0]).not.toMatch(/Tk/);
  });
  it("uniform charge collapses to one figure", () => {
    const cfg = { ...DEFAULT_SHIPPING, districtCharges: { Dhaka: 12000 }, freeDeliveryMin: 0 };
    expect(deliverySummaryLines(cfg, { format: fmt })[0]).toContain("all over Bangladesh");
  });
});

describe("whatsapp help url", () => {
  it("builds wa.me with encoded context", () => {
    expect(whatsappHelpUrl("01712345678", "Hi, help with my bag")).toBe(
      "https://wa.me/8801712345678?text=Hi%2C%20help%20with%20my%20bag",
    );
  });
  it("null without a usable phone", () => {
    expect(whatsappHelpUrl("", "x")).toBeNull();
    expect(whatsappHelpUrl(undefined, "x")).toBeNull();
    expect(whatsappHelpUrl("123", "x")).toBeNull();
  });
});

describe("manual payment label", () => {
  it("derives from gateway names", () => {
    expect(manualPaymentLabel([{ name: "bKash" }])).toBe("Mobile banking (bKash)");
    expect(manualPaymentLabel([{ name: "Rocket" }, { name: "Upay" }])).toBe(
      "Mobile banking (Rocket / Upay)",
    );
    expect(manualPaymentLabel([{ name: "A" }, { name: "B" }, { name: "C" }])).toContain("+1 more");
    expect(manualPaymentLabel([])).toBe("Mobile banking");
  });
});

describe("checkout draft persistence", () => {
  it("never serializes payment/sensitive fields", () => {
    const raw = serializeDraft({
      name: "Ayesha",
      phone: "01712345678",
      district: "Dhaka",
      thana: "Mirpur",
      address: "House 1",
      optionId: "inside-dhaka",
      transactionId: "SECRET1",
      senderNumber: "01812345678",
      coupon: "X",
      payment: "manual",
    } as never);
    expect(raw).not.toContain("SECRET1");
    expect(raw).not.toContain("01812345678");
    expect(parseDraft(raw)).toEqual({
      name: "Ayesha",
      phone: "01712345678",
      district: "Dhaka",
      thana: "Mirpur",
      address: "House 1",
      optionId: "inside-dhaka",
    });
  });
  it("corrupt/missing draft parses to empty", () => {
    expect(parseDraft(null)).toEqual(EMPTY_DRAFT);
    expect(parseDraft("{nope")).toEqual(EMPTY_DRAFT);
    expect(parseDraft("[1]")).toEqual(EMPTY_DRAFT);
  });
  it("server prefill wins per field, local fills gaps", () => {
    const local = { ...EMPTY_DRAFT, name: "Guest", phone: "01712345678", district: "Sylhet" };
    const merged = mergePrefill(
      { name: "Account Name", district: "Dhaka", address: "House 9" },
      local,
    );
    expect(merged).toMatchObject({
      name: "Account Name",
      phone: "01712345678",
      district: "Dhaka",
      address: "House 9",
    });
    expect(mergePrefill(undefined, local)).toEqual(local);
  });
});

describe("PDP variant choice — no size preselect", () => {
  const v = (size: string | null, colour: string | null, stockStatus = "in_stock") => ({
    size,
    colour,
    stockStatus,
    price: 10000,
  });
  it("multi-size: size unchosen, colour from first in-stock", () => {
    const c = initialVariantChoice([
      v("S", "Black", "out_of_stock"),
      v("M", "White"),
      v("L", "White"),
    ]);
    expect(c).toEqual({ size: null, colour: "White", sizeRequired: true });
  });
  it("single-size and no-size resolve immediately", () => {
    expect(initialVariantChoice([v("M", null), v("M", null)]).size).toBe("M");
    expect(initialVariantChoice([v(null, null)])).toEqual({
      size: null,
      colour: null,
      sizeRequired: false,
    });
    expect(initialVariantChoice([])).toEqual({ size: null, colour: null, sizeRequired: false });
  });
  it("price range spans buyable variants only", () => {
    const vs = [
      { ...v("S", null), price: 9000 },
      { ...v("M", null), price: 12000 },
      { ...v("L", null, "out_of_stock"), price: 5000 },
    ];
    expect(priceRange(vs)).toEqual({ min: 9000, max: 12000 });
    expect(priceRange([])).toBeNull();
  });
});

describe("manual sender validation matches server (required)", () => {
  const base = {
    name: "Ayesha",
    phone: "01712345678",
    district: "Dhaka",
    thana: "",
    address: "House 1",
    districtRequired: true,
    thanaRequired: false,
    payment: "manual" as const,
    hasGateway: true,
    transactionId: "9HX7K2LMNP",
    senderNumber: "",
  };
  it("empty sender is an error, valid sender passes", () => {
    expect(validateCheckout(base).senderNumber).toBeTruthy();
    expect(validateCheckout({ ...base, senderNumber: "01712345678" })).toEqual({});
    expect(validateCheckout({ ...base, senderNumber: "123" }).senderNumber).toBeTruthy();
  });
});

import { orderEtaText } from "@/features/checkout/ux";
describe("order confirmation ETA", () => {
  it("district-aware windows", () => {
    expect(orderEtaText("pending", "Dhaka", "2026-12-11T10:00:00+06:00")).toContain(
      "inside Dhaka, usually 1–2",
    );
    expect(orderEtaText("pending", "Sylhet", "2026-12-11T10:00:00+06:00")).toContain(
      "outside Dhaka, usually 2–4",
    );
    expect(orderEtaText("pending", null, "2026-12-11T10:00:00+06:00")).toContain("outside Dhaka");
  });
  it("null for terminal, courier copy when shipped", () => {
    expect(orderEtaText("delivered", "Dhaka", "2026-12-11")).toBeNull();
    expect(orderEtaText("cancelled", "Dhaka", "2026-12-11")).toBeNull();
    expect(orderEtaText("shipped", "Dhaka", "2026-12-11")).toContain("with the courier");
  });
});
