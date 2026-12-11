import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { gateFallbackClaims } from "@/features/content/site-content";
import { activeFilterChips, priceBandLabel, PRICE_BANDS } from "@/features/shop/filter-params";

const read = (p: string) => readFileSync(p, "utf8");

describe("trust claims only when settings-enabled", () => {
  it("strips seeded COD/exchange fallback claims when disabled", () => {
    const body = "Fresh fashion at {store}. Cash on delivery, easy size exchange.";
    expect(gateFallbackClaims(body, { codEnabled: false, trust: { exchange: false } }))
      .toBe("Fresh fashion at {store}.");
    expect(gateFallbackClaims(body, { codEnabled: true, trust: { exchange: false } }))
      .toContain("Cash on delivery");
    expect(gateFallbackClaims(body, { codEnabled: true, trust: { exchange: false } }))
      .not.toContain("exchange");
    expect(gateFallbackClaims(body, { codEnabled: true, trust: { exchange: true } })).toBe(body);
  });
  it("delivery trust strip/footer are gated and PDP has no hardcoded exchange promise", () => {
    expect(read("src/app/(storefront)/page.tsx")).toContain("config.trust.delivery ?");
    expect(read("src/components/storefront/Footer.tsx")).toContain("config.trust.delivery &&");
    expect(read("src/components/storefront/ProductPurchase.tsx"))
      .not.toContain("Size exchange within 7 days with tags intact");
    expect(read("src/app/(storefront)/shop/page.tsx")).not.toContain("cash on delivery all over Bangladesh");
  });
});

describe("currency symbol from settings", () => {
  it("price band labels are generated from the passed symbol", () => {
    expect(priceBandLabel(PRICE_BANDS[1]!, "$")).toBe("$500 – $1,000");
    expect(priceBandLabel(PRICE_BANDS[0]!, "Rs ")).toBe("Under Rs 500");
  });
  it("no hardcoded taka sign in UI components/pages", () => {
    for (const p of [
      "src/components/storefront/Header.tsx", "src/components/storefront/ArchiveFilters.tsx",
      "src/components/admin/ProductForm.tsx", "src/components/admin/settings-controls.tsx",
      "src/app/admin/(panel)/marketing/page.tsx", "src/app/admin/(panel)/settings/page.tsx",
      "src/app/admin/(panel)/products/page.tsx",
    ]) expect(read(p), p).not.toContain("৳");
  });
});

describe("archive dedupe + stable pagination", () => {
  it("filter-chip hrefs drop duplicate params", () => {
    const chips = activeFilterChips(
      { size: ["M", "M"], colour: ["Red", "Red"] },
      { categories: new Map(), brands: new Map(), tags: new Map() },
      (n) => String(n),
    );
    for (const c of chips) {
      const params = new URLSearchParams(c.href.split("?")[1] ?? "");
      for (const k of new Set(params.keys())) {
        expect(new Set(params.getAll(k)).size).toBe(params.getAll(k).length);
      }
    }
  });
  it("every archive/search sort has an id tiebreaker", () => {
    const q = read("src/server/catalog/queries.ts");
    expect(q).toContain('"price-low": "p.price ASC, p.id ASC"');
    expect(q).toContain('relevance: "exact_sku DESC, score DESC, p.id DESC"');
    expect(read("src/app/(storefront)/shop/page.tsx")).toContain("p.created_at DESC, p.id DESC");
  });
});

describe("confirm, ids, carousel, search limits, seo", () => {
  it("no native confirm; dialog ids are per-instance", () => {
    expect(read("src/components/admin/guarded-form.tsx")).not.toContain("window.confirm");
    expect(read("src/components/admin/guarded-form.tsx")).toContain("UnsavedChangesDialog");
    expect(read("src/components/ui/confirm-dialog.tsx")).toContain("useId");
    expect(read("src/components/storefront/QuickAddSheet.tsx")).toContain("useId");
  });
  it("hero pause is explicit and off-screen slides are inert", () => {
    const hero = read("src/components/storefront/HeroCarousel.tsx");
    expect(hero).toContain("userPaused");
    expect(hero).toContain("inert={effective.length > 1 && i !== index}");
    expect(hero).toContain("min-w-10");
  });
  it("search suggestions are rate-limited server-side and cached client-side", () => {
    expect(read("src/app/api/search/suggestions/route.ts")).toContain("rateLimit(");
    expect(read("src/components/storefront/Header.tsx")).toContain("suggestionCache");
  });
  it("sitemap is complete, deduped and capped; categories canonical", () => {
    const sm = read("src/app/sitemap.ts");
    expect(sm).toContain("/categories");
    expect(sm).toContain("/contact");
    expect(sm).toContain("MAX_URLS");
    expect(read("src/app/(storefront)/categories/page.tsx"))
      .toContain('alternates: { canonical: "/categories" }');
  });
  it("key controls keep 40px targets", () => {
    expect(read("src/components/storefront/Footer.tsx")).not.toContain("min-h-8");
    expect(read("src/components/storefront/ProductRail.tsx")).toContain("h-10 w-10");
    expect(read("src/components/storefront/recipes.ts")).toContain("min-h-10 shrink-0");
  });
});

describe("live findings batch", () => {
  it("order detail has ship/deliver, courier, payment and timeline actions", () => {
    const page = read("src/app/admin/(panel)/orders/[number]/page.tsx");
    for (const s of ["Mark shipped", "Mark delivered", "Courier & note", "Mark COD paid", "Mark refunded", "Timeline"])
      expect(page).toContain(s);
    const actions = read("src/server/admin/actions.ts");
    expect(actions).toContain("saveOrderCourierNote");
    expect(actions).toContain("settleOrderPayment");
  });
  it("literal NONE order prefix means no prefix", () => {
    expect(read("src/server/settings/load.ts")).toContain('clean === "NONE" ? "" : clean');
    expect(read("src/app/admin/(panel)/settings/page.tsx")).toContain('placeholder="No prefix"');
    expect(read("src/app/admin/(panel)/settings/page.tsx")).not.toContain('placeholder="None"');
  });
  it("PDP has one colour selector; checkout has no CSS field order", () => {
    const pdp = read("src/components/storefront/ProductPurchase.tsx");
    expect(pdp).not.toContain("data-colour-thumb");
    expect(pdp).toContain("ColourChip");
    expect(read("src/components/storefront/CheckoutForm.tsx")).not.toContain("style={{ order:");
    expect(read("src/components/storefront/CheckoutForm.tsx")).toContain("inFieldOrder");
  });
  it("placeholder is initials/pattern, demo art labelled, no fake photo", async () => {
    const { productInitials } = await import("@/components/storefront/ProductPlaceholder");
    expect(productInitials("Cotton Kurti Floral")).toBe("CK");
    expect(read("public/demo/cotton-kurti-floral-1.svg")).toContain("demo placeholder");
    expect(read("public/demo/cotton-kurti-floral-1.svg")).toContain("weave");
  });
  it("products list shows thumbs/variants/stock; form order + size sort", () => {
    const list = read("src/app/admin/(panel)/products/page.tsx");
    expect(list).toContain("variantLabel");
    expect(list).toContain("thumbBy");
    const form = read("src/components/admin/ProductForm.tsx");
    expect(form.indexOf('title="Images')).toBeLessThan(form.indexOf('title="SEO"'));
    expect(form).toContain("sortVariantsBySize(data.variants!)");
  });
});
