import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  isManualOrderSource, manualOrderTotals, orderItemsSignature,
  orderSourceLabel, parseTakaToPoisha,
} from "@/commerce/manual-order";

describe("manual order totals", () => {
  it("auto delivery, no discount", () => {
    expect(manualOrderTotals({ subtotal: 100000, couponDiscount: 0, manualDiscount: 0, autoDelivery: 6000 }))
      .toEqual({ ok: true, discount: 0, manualDiscount: 0, delivery: 6000, total: 106000 });
  });
  it("coupon + manual discount stack, delivery override wins", () => {
    expect(manualOrderTotals({
      subtotal: 100000, couponDiscount: 10000, manualDiscount: 5000,
      autoDelivery: 6000, deliveryOverride: 0,
    })).toEqual({ ok: true, discount: 15000, manualDiscount: 5000, delivery: 0, total: 85000 });
  });
  it("discount capped at subtotal, manual part shrinks first", () => {
    const r = manualOrderTotals({
      subtotal: 50000, couponDiscount: 40000, manualDiscount: 30000, autoDelivery: 6000,
    });
    expect(r).toEqual({ ok: true, discount: 50000, manualDiscount: 10000, delivery: 6000, total: 6000 });
  });
  it("rejects negative / fractional / huge amounts", () => {
    expect(manualOrderTotals({ subtotal: -1, couponDiscount: 0, manualDiscount: 0, autoDelivery: 0 }).ok).toBe(false);
    expect(manualOrderTotals({ subtotal: 100.5, couponDiscount: 0, manualDiscount: 0, autoDelivery: 0 }).ok).toBe(false);
    expect(manualOrderTotals({ subtotal: 1000, couponDiscount: 0, manualDiscount: 0, autoDelivery: 0, deliveryOverride: -5 }).ok).toBe(false);
  });
});

describe("taka parsing + sources + duplicate signature", () => {
  it("parses taka text to poisha", () => {
    expect(parseTakaToPoisha("1,250.50")).toBe(125050);
    expect(parseTakaToPoisha("60")).toBe(6000);
    expect(parseTakaToPoisha("")).toBeNull();
    expect(parseTakaToPoisha("-10")).toBeNull();
    expect(parseTakaToPoisha("abc")).toBeNull();
  });
  it("sources", () => {
    expect(isManualOrderSource("phone")).toBe(true);
    expect(isManualOrderSource("walk_in")).toBe(true);
    expect(isManualOrderSource("website")).toBe(false);
    expect(orderSourceLabel("whatsapp")).toBe("WhatsApp");
    expect(orderSourceLabel(null)).toBe("Website");
  });
  it("signature is order-independent and merges quantities", () => {
    expect(orderItemsSignature([{ variantId: "b", qty: 1 }, { variantId: "a", qty: 2 }]))
      .toBe(orderItemsSignature([{ variantId: "a", qty: 1 }, { variantId: "a", qty: 1 }, { variantId: "b", qty: 1 }]));
    expect(orderItemsSignature([{ variantId: "a", qty: 1 }]))
      .not.toBe(orderItemsSignature([{ variantId: "a", qty: 2 }]));
  });
});

describe("manual order wiring guards", () => {
  const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  it("privileged fields are server-only, never in CheckoutInput", () => {
    const place = read("src/server/orders/place-order.ts");
    const inputBlock = place.slice(place.indexOf("interface CheckoutInput"), place.indexOf("export type PlaceOrderResult"));
    for (const field of ["deliveryOverride", "manualDiscount", "allowBlocked", "source"])
      expect(inputBlock).not.toContain(field);
    expect(place).toContain("manual?: ManualOrderOptions");
  });
  it("creation + helpers are manager-gated and audited", () => {
    expect(read("src/server/admin/manual-order-actions.ts")).toContain('requireStaff("manager")');
    expect(read("src/server/admin/manual-order-actions.ts")).toContain('"order.manual_create"');
    expect(read("src/app/api/admin/manual-order/route.ts")).toContain('requireStaff("manager")');
    expect(read("src/app/admin/(panel)/orders/new/page.tsx")).toContain('requireStaffPage("manager")');
  });
  it("migration adds source/manual_discount/created_by", () => {
    const sql = read("src/server/db/migrations/0012_manual-orders.sql");
    expect(sql).toContain("`source`");
    expect(sql).toContain("`manual_discount`");
    expect(sql).toContain("`created_by`");
  });
});
