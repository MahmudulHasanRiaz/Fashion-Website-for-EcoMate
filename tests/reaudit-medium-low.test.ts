import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { gateLegalBody, LEGAL_PAGES } from "@/features/content/legal-pages";
import { takaToPoisha, MAX_MONEY_POISHA } from "@/lib/money";
const read = (p: string) => readFileSync(p, "utf8");

describe("re-audit medium/low", () => {
  it("legal claims gated when services off", () => {
    const all = LEGAL_PAGES.map((p) => gateLegalBody(p.body, {
      codEnabled: false, gateways: [], exchange: false, freeDelivery: false, nationwide: false,
    })).join("\n");
    expect(all).not.toMatch(/Cash on delivery \(COD\)|bKash|Nagad|Size exchange|free-delivery limit|all over Bangladesh/);
  });
  it("legal claims kept when enabled", () => {
    const payment = LEGAL_PAGES.find((p) => p.slug === "payment-and-cod")!;
    const out = gateLegalBody(payment.body, { codEnabled: true, gateways: ["bKash", "Nagad"], exchange: true, freeDelivery: true, nationwide: true });
    expect(out).toContain("Cash on delivery");
    expect(out).toContain("bKash or Nagad");
  });
  it("money input bounded", () => {
    expect(takaToPoisha("1450.50")).toBe(145050);
    expect(takaToPoisha("1e20")).toBe(MAX_MONEY_POISHA);
    expect(takaToPoisha("-5")).toBe(0);
    expect(takaToPoisha("abc")).toBe(0);
  });
  it("bridge dedupe verifies signature first; auth limiter covers credential changes + chunked cap", () => {
    const h = read("src/bridge/handler.ts");
    expect(h.indexOf("verifyDelivery(c.webhookSecret")).toBeLessThan(h.indexOf("INSERT INTO bridge_deliveries"));
    const a = read("src/app/api/auth/[...all]/route.ts");
    for (const p of ["/change-password", "/two-factor/enable", "/two-factor/disable"]) expect(a).toContain(p);
    expect(a).toContain("readBodyCapped");
  });
  it("demo excluded from export/stats/lookup; demo coupon disabled", () => {
    expect(read("src/app/api/admin/export/route.ts")).toContain("eq(orders.isDemo, false)");
    expect(read("src/server/orders/queries.ts")).toContain("is_demo = 0");
    expect(read("src/server/demo/seed-demo.ts")).toMatch(/DEMO_COUPON_CODE\},'percent',10,100000,30000,0,0,1/);
    expect(read("src/server/db/migrations/0018_audit-indexes.sql")).toContain("orders_demo_created_status_idx");
  });
  it("only selected font class; PDP thumbs sized", () => {
    expect(read("src/app/layout.tsx")).toContain("FONT_VARS[config.theme.font]");
    expect(read("src/components/storefront/ProductPurchase.tsx")).toContain("sizes={THUMB_SIZES}");
  });
});
