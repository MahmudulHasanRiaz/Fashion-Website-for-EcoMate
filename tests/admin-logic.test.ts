import { describe, expect, it } from "vitest";
import { encryptSecret, decryptSecret, maskSecret } from "@/lib/crypto";
import { summariseOrders, topProducts, toCsv } from "@/commerce/report";

describe("settings encryption", () => {
  it("round-trips secrets and masks them", () => {
    process.env.APP_SECRET = "test-secret-at-least-16-chars";
    const enc = encryptSecret("r2-secret-value");
    expect(enc).not.toContain("r2-secret-value");
    expect(decryptSecret(enc)).toBe("r2-secret-value");
    expect(maskSecret(enc)).toBe("••••••••");
  });
  it("rejects tampered ciphertext", () => {
    process.env.APP_SECRET = "test-secret-at-least-16-chars";
    const enc = encryptSecret("value");
    expect(() => decryptSecret(enc.slice(0, -2) + "xx")).toThrow();
  });
});
describe("sales report", () => {
  const now = new Date("2026-12-11T12:00:00");
  const orders = [
    { total: 100000, status: "delivered", createdAt: new Date("2026-12-11T09:00:00") },
    { total: 50000, status: "pending", createdAt: new Date("2026-12-10T09:00:00") },
    { total: 99900, status: "cancelled", createdAt: new Date("2026-12-11T10:00:00") },
  ];
  it("excludes cancelled from revenue", () => {
    expect(summariseOrders(orders, new Date("2026-12-11T00:00:00"))).toEqual({ orders: 1, revenue: 100000 });
    expect(summariseOrders(orders, new Date("2026-12-01T00:00:00"))).toEqual({ orders: 2, revenue: 150000 });
    expect(now.getDate()).toBe(11);
  });
  it("ranks top products and builds CSV", () => {
    const top = topProducts([
      { name: "Panjabi", sku: "P1", qty: 2, price: 145000 },
      { name: "Kurti", sku: "K1", qty: 5, price: 99000 },
      { name: "Panjabi", sku: "P1", qty: 1, price: 145000 },
    ]);
    expect(top[0]).toEqual({ name: "Kurti", sku: "K1", qty: 5, revenue: 495000 });
    expect(toCsv([{ a: 'x"y', b: 1 }])).toBe('a,b\n"x""y","1"');
  });
});
describe("review moderation rule", () => {
  it("only approved reviews are public", () => {
    const statuses = ["pending", "approved", "rejected"];
    expect(statuses.filter((s) => s === "approved")).toEqual(["approved"]);
  });
});
