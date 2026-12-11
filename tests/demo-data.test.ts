import { describe, expect, it } from "vitest";
import { demoCategories, demoProducts } from "@/features/catalog/demo-data";
describe("demo data", () => {
  it("has categories and products with integer poisha prices", () => {
    expect(demoCategories.length).toBeGreaterThan(0);
    for (const p of demoProducts) { expect(Number.isInteger(p.price)).toBe(true); expect(p.sku).toBeTruthy(); }
  });
});
