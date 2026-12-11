import { describe, expect, it } from "vitest";
import {
  activeFilterChips, clearAllHref, effectivePriceRange, loadMoreState,
  loadedPages, priceBandLabel, PRICE_BANDS, shapeVariantFacets, sortLabel,
} from "@/features/shop/filter-params";
import { sizeRangeLabel, sortSizes } from "@/features/catalog/size-order";
import { formatMoney } from "@/lib/money";

const names = {
  categories: new Map([["women", "Women"]]),
  brands: new Map([["aranya", "Aranya"]]),
  tags: new Map([["eid", "Eid"]]),
};

describe("price bands", () => {
  it("band applies when no custom range; custom wins over band", () => {
    expect(effectivePriceRange({ band: "500-1000" }))
      .toMatchObject({ min: 50000, max: 100000 });
    expect(effectivePriceRange({ band: "500-1000", min: "700" }))
      .toMatchObject({ min: 70000, max: undefined, band: null });
    expect(effectivePriceRange({ band: "bogus" })).toMatchObject({ band: null });
    expect(effectivePriceRange({ band: "over-5000" })).toMatchObject({ min: 500000, max: undefined });
  });
  it("band label follows store currency symbol", () => {
    expect(priceBandLabel(PRICE_BANDS[0]!)).toContain("৳");
    expect(priceBandLabel(PRICE_BANDS[0]!, "$")).toContain("$");
    expect(priceBandLabel(PRICE_BANDS[0]!, "$")).not.toContain("৳");
  });
});

describe("size/colour/stock chips + clear-all context", () => {
  const sp = {
    category: "women", size: ["M", "L"], colour: "Black", stock: "1",
    band: "under-500", sort: "newest", view: "list", page: "3",
  };
  it("chips label size, colour, stock and band; removal keeps the rest", () => {
    const chips = activeFilterChips(sp, names, formatMoney);
    expect(chips.map((c) => c.label)).toEqual(
      expect.arrayContaining(["Women", "Size M", "Size L", "Black", "In stock only"]));
    const sizeM = chips.find((c) => c.key === "size:M")!;
    expect(sizeM.href).toContain("size=L");
    expect(sizeM.href).toContain("category=women");
    expect(sizeM.href).not.toContain("page=");
    const price = chips.find((c) => c.key === "price")!;
    expect(price.label).toContain("Under");
    expect(price.href).not.toContain("band=");
  });
  it("clear-all keeps category/sale/sort/view, drops narrowing filters", () => {
    const href = clearAllHref(sp);
    expect(href).toContain("category=women");
    expect(href).toContain("sort=newest");
    expect(href).not.toContain("size=");
    expect(href).not.toContain("stock=");
    expect(clearAllHref({ sale: "1", brand: "aranya" })).toBe("/shop?sale=1");
    expect(clearAllHref({})).toBe("/shop");
  });
});

describe("variant facet shaping", () => {
  it("sizes sort in wearing order, case duplicates merge, blanks drop", () => {
    const sizes = shapeVariantFacets([
      { value: "XL", count: 2 }, { value: "s", count: 3 }, { value: "S", count: 1 },
      { value: "M", count: 5 }, { value: " ", count: 9 }, { value: null, count: 4 },
      { value: "32", count: 1 }, { value: "L", count: 0 },
    ], "size");
    expect(sizes).toEqual([
      { value: "s", count: 4 }, { value: "M", count: 5 },
      { value: "XL", count: 2 }, { value: "32", count: 1 },
    ]);
  });
  it("colours sort A–Z", () => {
    expect(shapeVariantFacets(
      [{ value: "Red", count: 1 }, { value: "black", count: 2 }], "colour",
    ).map((c) => c.value)).toEqual(["black", "Red"]);
  });
});

describe("sort labels + load-more maths", () => {
  it("shopper labels, unknown values fall back", () => {
    expect(sortLabel("default", "Default")).toBe("Recommended");
    expect(sortLabel("popularity", "Popularity")).toBe("Most viewed");
    expect(sortLabel("featured", "Featured")).toBe("Handpicked");
    expect(sortLabel("mystery", "Mystery")).toBe("Mystery");
  });
  it("loaded pages clamp; showing/hasMore honest at 0/1/many", () => {
    expect(loadedPages(undefined)).toBe(1);
    expect(loadedPages("0")).toBe(1);
    expect(loadedPages("999")).toBe(20);
    expect(loadMoreState(0, 1)).toMatchObject({ showing: 0, hasMore: false });
    expect(loadMoreState(1, 1)).toMatchObject({ showing: 1, hasMore: false });
    expect(loadMoreState(50, 1)).toMatchObject({ showing: 24, hasMore: true, nextPage: 2 });
    expect(loadMoreState(50, 3)).toMatchObject({ showing: 50, hasMore: false });
  });
});

describe("card size range", () => {
  it("single, range, empty", () => {
    expect(sizeRangeLabel(["M"])).toBe("M");
    expect(sizeRangeLabel(sortSizes(["XL", "S", "M"]))).toBe("S–XL");
    expect(sizeRangeLabel([])).toBeNull();
    expect(sizeRangeLabel(undefined)).toBeNull();
  });
});
