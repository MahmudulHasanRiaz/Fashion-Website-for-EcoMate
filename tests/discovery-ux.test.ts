import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { booleanQueryFor, rankCategoryMatches, searchTerms } from "@/server/catalog/queries";
import { heroCtaLabel, heroTitleClass } from "@/components/storefront/HeroCarousel";

const read = (path: string) => readFileSync(path, "utf8");

describe("forgiving search helpers", () => {
  it("normalises, dedupes and caps terms", () => {
    expect(searchTerms("  Red, red EID dress!! ")).toEqual(["red", "eid", "dress"]);
    expect(searchTerms("a b c d e f g h")).toHaveLength(6);
    expect(searchTerms("!!!")).toEqual([]);
  });
  it("builds all-term and any-term boolean queries", () => {
    expect(booleanQueryFor(["red", "dress"], "all")).toBe("+red* +dress*");
    expect(booleanQueryFor(["red", "dress"], "any")).toBe("red* dress*");
  });
  it("ranks category suggestions and hides empty categories", () => {
    const cats = [
      { slug: "women", name: "Women", count: 12 },
      { slug: "womens-shoes", name: "Women Shoes", count: 3 },
      { slug: "mens-women", name: "Men & Women", count: 30 },
      { slug: "winter", name: "Winter Women", count: 0 },
    ];
    expect(rankCategoryMatches(cats, "women").map((c) => c.slug))
      .toEqual(["women", "womens-shoes", "mens-women"]);
    expect(rankCategoryMatches(cats, "")).toEqual([]);
  });
});

describe("hero dynamic ranges", () => {
  it("shrinks headline type as length grows, never truncates", () => {
    expect(heroTitleClass("Eid Collection")).toContain("text-display");
    expect(heroTitleClass("x".repeat(45))).toContain("2.75rem");
    expect(heroTitleClass("x".repeat(90))).toContain("2.25rem");
    const hero = read("src/components/storefront/HeroCarousel.tsx");
    expect(hero).not.toContain("line-clamp");
    expect(hero).not.toContain("fallbackImages");
  });
  it("labels the CTA from its destination", () => {
    expect(heroCtaLabel("/shop?sale=1")).toBe("Shop sale");
    expect(heroCtaLabel("/shop?category=women")).toBe("Shop the collection");
    expect(heroCtaLabel("/categories")).toBe("Browse categories");
    expect(heroCtaLabel(null)).toBe("Shop now");
  });
});

describe("discovery chrome wiring", () => {
  const header = read("src/components/storefront/Header.tsx");
  const footer = read("src/components/storefront/Footer.tsx");
  const bottomNav = read("src/components/storefront/BottomNav.tsx");
  const home = read("src/app/(storefront)/page.tsx");

  it("categories page is linked from View all, drawer and bottom nav", () => {
    expect(home).toContain('href="/categories"');
    expect(header).toContain('href="/categories"');
    expect(bottomNav).toContain('"/categories"');
    expect(bottomNav).toContain('"Categories"');
    expect(bottomNav).not.toContain("label: \"Wishlist\"");
  });
  it("drawer is a collapsed accordion with a Pages section, no jungle", () => {
    expect(header).toContain("aria-expanded={open}");
    expect(header).toContain("buildCategoryTree");
    expect(header).toContain(">Pages</p>");
    expect(header).toContain("Admin dashboard");
    expect(header).not.toContain("Appearance");
    expect(header).not.toContain('id="menu-search"');
  });
  it("mobile search is icon + overlay with recent/popular/suggestions", () => {
    expect(header).toContain("RECENT_SEARCHES_KEY");
    expect(header).toContain("/api/search/suggestions");
    expect(header).toContain("autoFocus");
    expect(header).not.toContain("header-search-mobile");
    // Subtle radius, compact height — no pill search bars.
    expect(header).toContain("h-10 w-full rounded-md");
    expect(header).not.toContain("rounded-full border border-border-strong bg-background py-2");
  });
  it("footer WhatsApp is a real wa.me link, no Appearance row", () => {
    expect(footer).toContain("https://wa.me/");
    expect(footer).toContain("c.footerWhatsappLabel"); // admin-editable copy, seeded default in site-content
    expect(footer).not.toContain("Appearance");
    expect(footer).not.toContain("ThemeToggle");
  });
  it("home shows at most two deduped product sections, trust wraps", () => {
    expect(home).toContain(".slice(0, 2)");
    expect(home).not.toContain("block truncate text-[13px]");
    expect(home).toContain("uniqueSectionBlocks");
  });
  it("bottom nav returns on scroll up / top / bottom", () => {
    expect(bottomNav).toContain("delta < -4");
    expect(bottomNav).toContain("y < 80");
    expect(bottomNav).toContain("nearBottom");
  });
});
