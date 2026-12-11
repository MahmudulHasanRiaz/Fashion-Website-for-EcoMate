import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  clampPage, onboardingSteps, pageCount, pageRange, parseDistrictCharges,
  parsePage, validateCoupon,
} from "@/lib/admin-list";
import { encodeQr, qrCapacityBytes, qrFormatBits, qrVersionBits } from "@/lib/qr";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

describe("admin pagination", () => {
  it("parses and clamps pages", () => {
    expect(parsePage(undefined)).toBe(1);
    expect(parsePage("abc")).toBe(1);
    expect(parsePage("-3")).toBe(1);
    expect(parsePage("4")).toBe(4);
    expect(pageCount(0)).toBe(1);
    expect(pageCount(41)).toBe(3);
    expect(clampPage(999, 41)).toBe(3);
    expect(clampPage(0, 41)).toBe(1);
  });
  it("ranges are honest", () => {
    expect(pageRange(1, 137)).toEqual({ from: 1, to: 20 });
    expect(pageRange(7, 137)).toEqual({ from: 121, to: 137 });
    expect(pageRange(1, 0)).toEqual({ from: 0, to: 0 });
  });
});

describe("coupon validation", () => {
  const base = { code: "EID10", type: "percent", value: 10, minSubtotal: 0, maxDiscount: null, usageLimit: null };
  it("accepts valid coupons", () => {
    expect(validateCoupon(base)).toBeNull();
    expect(validateCoupon({ ...base, value: 100 })).toBeNull();
    expect(validateCoupon({ ...base, type: "fixed", value: 50000 })).toBeNull();
  });
  it("rejects percent over 100 and other bad values", () => {
    expect(validateCoupon({ ...base, value: 101 })).toMatch(/100%/);
    expect(validateCoupon({ ...base, value: 0 })).toMatch(/above 0/);
    expect(validateCoupon({ ...base, code: " " })).toMatch(/required/);
    expect(validateCoupon({ ...base, minSubtotal: -1 })).toMatch(/negative/);
    expect(validateCoupon({ ...base, usageLimit: 0 })).toMatch(/at least 1/);
  });
});

describe("district charges structured editor parsing", () => {
  it("zips parallel arrays, taka to poisha, last duplicate wins", () => {
    expect(parseDistrictCharges(["Dhaka", "Khulna", "Dhaka"], ["60", "120.50", "70"]))
      .toEqual({ Dhaka: 7000, Khulna: 12050 });
  });
  it("drops blank/invalid/negative rows but keeps free (0)", () => {
    expect(parseDistrictCharges(["", "Dhaka", "Sylhet"], ["60", "-5", "0"]))
      .toEqual({ Sylhet: 0 });
  });
  it("falls back to the legacy textarea format", () => {
    expect(parseDistrictCharges([], [], "Dhaka=60\nChattogram=120"))
      .toEqual({ Dhaka: 6000, Chattogram: 12000 });
  });
});

describe("onboarding checklist", () => {
  it("links every step and reflects state", () => {
    const steps = onboardingSteps({
      hasProduct: false, deliveryConfigured: true, paymentConfigured: true,
      ecomateConnected: false, legalPagesReady: true,
    });
    expect(steps).toHaveLength(5);
    expect(steps.every((s) => s.href.startsWith("/admin"))).toBe(true);
    expect(steps.find((s) => s.id === "product")?.done).toBe(false);
    expect(steps.find((s) => s.id === "legal")?.href).toBe("/admin/content");
  });
});

describe("local QR encoder (2FA)", () => {
  it("format/version BCH bits match the QR spec tables", () => {
    // Level M, mask 0 format information is the well-known 0x5412.
    expect(qrFormatBits(0)).toBe(0x5412);
    // Version 7 version information.
    expect(qrVersionBits(7)).toBe(0x07c94);
  });
  it("encodes a typical otpauth URI with finder patterns and dark module", () => {
    const uri = "otpauth://totp/Fashion%20Store:owner@example.com?secret=JBSWY3DPEHPK3PXP&issuer=Fashion%20Store&algorithm=SHA1&digits=6&period=30";
    const m = encodeQr(uri);
    expect(m).not.toBeNull();
    const size = m!.length;
    expect((size - 17) % 4).toBe(0);
    // Finder pattern corners.
    expect(m![0]![0]).toBe(true);
    expect(m![0]![6]).toBe(true);
    expect(m![0]![7]).toBe(false); // separator
    expect(m![3]![3]).toBe(true); // finder centre
    expect(m![0]![size - 1]).toBe(true);
    expect(m![size - 1]![0]).toBe(true);
    // Dark module.
    expect(m![size - 8]![8]).toBe(true);
    // Timing patterns alternate.
    expect(m![6]![8]).toBe(true);
    expect(m![6]![9]).toBe(false);
  });
  it("small text uses version 1 (21x21), oversized returns null", () => {
    expect(encodeQr("HELLO")!.length).toBe(21);
    expect(encodeQr("x".repeat(qrCapacityBytes() + 50))).toBeNull();
    expect(encodeQr("x".repeat(qrCapacityBytes()))).not.toBeNull();
  });
  it("is deterministic", () => {
    expect(encodeQr("otpauth://totp/x?secret=ABC")).toEqual(encodeQr("otpauth://totp/x?secret=ABC"));
  });
});

describe("phase D admin surfaces (source guards)", () => {
  it("no silent list caps remain in admin pages", () => {
    for (const p of [
      "src/app/admin/(panel)/products/page.tsx",
      "src/app/admin/(panel)/orders/page.tsx",
      "src/app/admin/(panel)/customers/page.tsx",
      "src/app/admin/(panel)/users/page.tsx",
      "src/app/admin/(panel)/marketing/page.tsx",
    ]) {
      const src = read(p);
      expect(src, p).not.toMatch(/\.limit\((50|100|200)\)/);
      expect(src, p).toContain("Pagination");
      expect(src, p).toContain("ResultsSummary");
    }
  });
  it("duplicated edit+delete lists are gone (inline row editors)", () => {
    for (const p of [
      "src/app/admin/(panel)/content/page.tsx",
      "src/app/admin/(panel)/taxonomy/page.tsx",
      "src/app/admin/(panel)/marketing/page.tsx",
      "src/app/admin/(panel)/settings/page.tsx",
    ]) {
      expect(read(p), p).toContain("RowEditor");
    }
  });
  it("content lists legal pages with preview; settings has tabs + district editor", () => {
    const content = read("src/app/admin/(panel)/content/page.tsx");
    expect(content).toContain("ensureLegalPages");
    expect(content).toContain("LEGAL_SLUGS");
    expect(content).toContain("Preview");
    const settings = read("src/app/admin/(panel)/settings/page.tsx");
    expect(settings).toContain("DistrictChargesEditor");
    expect(settings).toContain("StorageDriverFields");
    expect(settings).toContain("ThemeFields");
    expect(settings).not.toContain('name="districtCharges"');
  });
  it("destructive actions confirm; connected payment verify is gated", () => {
    const order = read("src/app/admin/(panel)/orders/[number]/page.tsx");
    expect(order).toContain("Back to orders");
    expect(order).toContain("!config.ecomateConnected");
    const actions = read("src/components/admin/order-actions.tsx");
    expect(actions).toContain("cancelled");
    expect(actions).toContain("ConfirmButton");
    const users = read("src/app/admin/(panel)/users/page.tsx");
    expect(users).toContain("Confirm role change");
    expect(users).toContain("Confirm revoke");
  });
});
