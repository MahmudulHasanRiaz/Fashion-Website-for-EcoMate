import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const page = readFileSync("src/app/(storefront)/order/[number]/page.tsx", "utf8");

describe("order confirmation page polish", () => {
  it("shows the status label once (chip), never repeated", () => {
    expect(page.match(/\{label\}/g)).toHaveLength(1);
  });
  it("keeps ETA config-driven and COD amount prominent", () => {
    expect(page).toContain(
      "orderEtaText(order.status, order.district, order.createdAt, config.shipping)",
    );
    expect(page).toContain("Keep ready for cash on delivery");
  });
  it("offers continue + track actions", () => {
    expect(page).toContain("Continue shopping");
    expect(page).toContain('href="/orders"');
  });
});
