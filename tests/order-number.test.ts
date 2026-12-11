import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  formatOrderNumber, isLegacyOrderNumber, isNewOrderNumber,
  normalizeOrderPrefix, orderDayKey,
} from "@/commerce/order-number";

describe("order numbers", () => {
  it("plain date + serial by default, no brand prefix", () => {
    expect(formatOrderNumber("", "261212", 1)).toBe("261212-0001");
    expect(formatOrderNumber("", "261212", 42)).toBe("261212-0042");
  });
  it("grows naturally past 9999", () => {
    expect(formatOrderNumber("", "261212", 9999)).toBe("261212-9999");
    expect(formatOrderNumber("", "261212", 10000)).toBe("261212-10000");
  });
  it("optional settings prefix only when set", () => {
    expect(formatOrderNumber("EF", "261212", 1)).toBe("EF-261212-0001");
    expect(normalizeOrderPrefix(" ef ")).toBe("EF");
    expect(normalizeOrderPrefix("e")).toBe("");
    expect(normalizeOrderPrefix("toolong!")).toBe("TOOL");
    expect(normalizeOrderPrefix(null)).toBe("");
  });
  it("day key is Asia/Dhaka regardless of server timezone", () => {
    // 2026-12-11 19:00 UTC = 2026-12-12 01:00 in Dhaka
    expect(orderDayKey(new Date("2026-12-11T19:00:00Z"))).toBe("261212");
    expect(orderDayKey(new Date("2026-12-11T17:59:00Z"))).toBe("261211");
  });
  it("recognises new and legacy numbers (both keep working)", () => {
    expect(isNewOrderNumber("261212-0001")).toBe(true);
    expect(isNewOrderNumber("EF-261212-10000")).toBe(true);
    expect(isLegacyOrderNumber("FS-MXJDT8LO-B7FFC0C23932741A")).toBe(true);
    expect(isNewOrderNumber("FS-MXJDT8LO-B7FFC0C23932741A")).toBe(false);
  });
  it("sequence is allocated atomically inside the order transaction", () => {
    const src = readFileSync("src/server/orders/place-order.ts", "utf8");
    expect(src).toContain("INSERT INTO order_number_counters");
    expect(src).toContain("ON DUPLICATE KEY UPDATE seq = seq + 1");
    expect(src).toContain("FOR UPDATE");
    expect(src).not.toContain("randomBytes");
    const mig = readFileSync("src/server/db/migrations/0016_order-number-counters.sql", "utf8");
    expect(mig).toContain("order_number_counters");
  });
});
