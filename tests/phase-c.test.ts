import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { swatchColour, isMultiColour } from "@/features/catalog/colour-swatch";
import { activeFilterChips, paginationWindow, parsePriceRange } from "@/features/shop/filter-params";
import { deliveryEstimate, orderTimeline } from "@/features/orders/timeline";
import { LEGAL_PAGES, LEGAL_SLUGS } from "@/features/content/legal-pages";
import { isSafeUrl } from "@/components/storefront/RichText";
import { formatMoney } from "@/lib/money";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

describe("colour swatches", () => {
  it("maps known and compound colour names", () => {
    expect(swatchColour("Red")).toBe("#dc2626");
    expect(swatchColour("light blue")).toBe("#7dd3fc");
    expect(swatchColour("Dark-Green")).toBe("#14532d");
    expect(swatchColour("Ivory")).toBe("#fffff0");
  });
  it("unknown colours return null (initial letter, never a wrong colour)", () => {
    expect(swatchColour("Jamdani Motif")).toBeNull();
    expect(isMultiColour("Multicolour")).toBe(true);
  });
});

describe("shop filter params", () => {
  it("price validation: invalid ignored, reversed swapped + flagged", () => {
    expect(parsePriceRange("500", "1000")).toEqual({ min: 50000, max: 100000, adjusted: false });
    expect(parsePriceRange("1000", "500")).toEqual({ min: 50000, max: 100000, adjusted: true });
    expect(parsePriceRange("-5", "abc")).toEqual({ min: undefined, max: undefined, adjusted: false });
    expect(parsePriceRange("", "")).toEqual({ min: undefined, max: undefined, adjusted: false });
  });
  it("chips label every active filter and link to the view minus it", () => {
    const chips = activeFilterChips(
      { category: "women", brand: ["aranya", "noor"], tag: "eid", q: "kurti", min: "500", sale: "1", sort: "newest" },
      {
        categories: new Map([["women", "Women"]]),
        brands: new Map([["aranya", "Aranya"], ["noor", "Noor"]]),
        tags: new Map([["eid", "Eid"]]),
      },
      formatMoney,
    );
    expect(chips.map((c) => c.label)).toContain("Women");
    expect(chips.map((c) => c.label)).toContain("Aranya");
    expect(chips).toHaveLength(7);
    const brandChip = chips.find((c) => c.key === "brand:aranya")!;
    expect(brandChip.href).toContain("brand=noor");
    expect(brandChip.href).not.toContain("aranya");
    expect(brandChip.href).toContain("sort=newest");
    const priceChip = chips.find((c) => c.key === "price")!;
    expect(priceChip.href).not.toContain("min=");
  });
  it("pagination window", () => {
    expect(paginationWindow(1, 3)).toEqual([1, 2, 3]);
    expect(paginationWindow(6, 12)).toEqual([1, 2, "…", 5, 6, 7, "…", 11, 12]);
    expect(paginationWindow(12, 12)).toEqual([1, 2, "…", 11, 12]);
  });
});

describe("order timeline", () => {
  it("journey states progress honestly", () => {
    const t = orderTimeline("shipped");
    expect(t.map((s) => s.state)).toEqual(["done", "done", "done", "current", "upcoming"]);
    expect(orderTimeline("delivered").every((s) => s.state === "done")).toBe(true);
    expect(orderTimeline("completed").every((s) => s.state === "done")).toBe(true);
  });
  it("terminal-bad statuses show no fake journey and no ETA", () => {
    expect(orderTimeline("cancelled")).toEqual([]);
    expect(deliveryEstimate("cancelled", "2026-12-01T00:00:00Z")).toBeNull();
    expect(deliveryEstimate("delivered", "2026-12-01T00:00:00Z")).toBeNull();
  });
  it("estimate is a labelled window", () => {
    expect(deliveryEstimate("pending", "2026-12-01T00:00:00Z")).toContain("Estimated delivery");
    expect(deliveryEstimate("shipped", "2026-12-01T00:00:00Z")).toContain("courier");
  });
});

describe("legal pages", () => {
  it("all five BD policy pages exist with rich bodies", () => {
    expect(LEGAL_PAGES.map((p) => p.slug)).toEqual([
      "privacy-policy", "terms-and-conditions", "shipping-and-delivery",
      "returns-and-refunds", "payment-and-cod",
    ]);
    for (const p of LEGAL_PAGES) {
      expect(p.body).toContain("## ");
      expect(p.body.length).toBeGreaterThan(300);
      expect(LEGAL_SLUGS.has(p.slug)).toBe(true);
    }
    const all = LEGAL_PAGES.map((p) => p.body).join("\n");
    expect(all).toMatch(/cash on delivery/i);
    expect(all).toMatch(/bKash/);
    expect(all).toMatch(/never ask for your.*PIN/i);
  });
  it("seed is insert-only (never overwrites admin edits)", () => {
    const seed = read("src/server/content/legal-seed.ts");
    expect(seed).toContain("INSERT IGNORE INTO cms_pages");
    expect(seed).not.toMatch(/UPDATE cms_pages|ON DUPLICATE KEY UPDATE/);
  });
});

describe("rich text safety", () => {
  it("only safe URLs render as links/images", () => {
    expect(isSafeUrl("https://example.com")).toBe(true);
    expect(isSafeUrl("/pages/privacy-policy")).toBe(true);
    expect(isSafeUrl("mailto:a@b.com")).toBe(true);
    expect(isSafeUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeUrl("data:text/html;base64,x")).toBe(false);
    expect(isSafeUrl("//evil.example")).toBe(false);
  });
  it("no dangerouslySetInnerHTML in RichText", () => {
    expect(read("src/components/storefront/RichText.tsx")).not.toContain("dangerouslySetInnerHTML");
  });
});

describe("phase C surface wiring", () => {
  it("header uses real categories, not hardcoded women/men/kids", () => {
    const header = read("src/components/storefront/Header.tsx");
    expect(header).not.toContain("category=women");
    expect(header).toContain("categories");
    expect(header).toContain('action="/search"');
  });
  it("cart add no longer auto-opens the drawer", () => {
    const provider = read("src/features/cart/CartProvider.tsx");
    expect(provider).not.toContain("setTimeout(() => setDrawerOpen(true)");
    expect(provider).toContain("Added to bag");
  });
  it("shop renders filters once (single ArchiveFilters usage)", () => {
    const shop = read("src/app/(storefront)/shop/page.tsx");
    expect(shop.match(/<ArchiveFilters/g)).toHaveLength(1);
    expect(shop).not.toContain('idPrefix=');
  });
  it("bottom nav has a Bag item with badge", () => {
    const nav = read("src/components/storefront/BottomNav.tsx");
    expect(nav).toContain("Bag");
    expect(nav).toContain("grid-cols-5");
  });
  it("footer has legal links, copyright, no coming-soon", () => {
    const footer = read("src/components/storefront/Footer.tsx");
    expect(footer).toContain("LEGAL_PAGES");
    expect(footer).toContain("c.footerCopyright"); // admin-editable copy, seeded default in site-content
    expect(footer.toLowerCase()).not.toContain("coming soon");
  });
});
