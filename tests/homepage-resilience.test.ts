import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { heroImageSrc } from "@/features/content/hero";

// Regression: homepage crashed after redeploy (digest 2683717561) because
// the server page called heroImageSrc exported from the "use client"
// HeroCarousel module. Pure helpers must live in a shared module.
describe("homepage resilience", () => {
  it("hero helpers are importable from shared module", () => {
    expect(heroImageSrc("/demo/x.svg")).toBeNull();
    expect(heroImageSrc("/uploads/hero.jpg")).toBe("/uploads/hero.jpg");
  });
  it("server pages do not import helpers from client HeroCarousel", () => {
    for (const f of ["src/app/(storefront)/page.tsx", "src/app/admin/(panel)/content/page.tsx"]) {
      const src = readFileSync(f, "utf8");
      expect(src).not.toMatch(/heroImageSrc[^;]*from "@\/components\/storefront\/HeroCarousel"/);
      expect(src).toContain('from "@/features/content/hero"');
    }
    const carousel = readFileSync("src/components/storefront/HeroCarousel.tsx", "utf8");
    expect(carousel).not.toMatch(/export (function|const) hero/);
  });
  it("homepage data sources fall back independently", () => {
    const src = readFileSync("src/app/(storefront)/page.tsx", "utf8");
    expect(src).toContain("categoryTree().catch");
    expect(src).toContain('activeBlocks("hero").catch');
    expect(src).toContain(".catch(() => emptyList)");
  });
});
