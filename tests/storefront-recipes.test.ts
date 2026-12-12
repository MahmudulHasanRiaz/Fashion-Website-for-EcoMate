import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { createElement } from "react";
import {
  alertCls, breadcrumbLinkCls, cardCls, chipCls, containerContent,
  containerNarrow, containerTransactional, containerWide, filterChipCls,
  numCls, qtyBtnCls, summaryCls, textareaCls, toolbarStickyCls,
} from "@/components/storefront/recipes";
import {
  AccountPageSkeleton, CartPageSkeleton, CheckoutPageSkeleton,
  CmsPageSkeleton, ContactPageSkeleton, HomePageSkeleton, OrderPageSkeleton,
  ProductPageSkeleton, SearchPageSkeleton, ShopPageSkeleton,
  TrackOrderPageSkeleton, WishlistPageSkeleton,
} from "@/components/storefront/skeletons";

describe("storefront recipes", () => {
  it("container scale shares one gutter system", () => {
    for (const c of [containerWide, containerContent]) {
      expect(c).toContain("mx-auto w-full");
      expect(c).toContain("px-4 sm:px-6 lg:px-8");
    }
    expect(containerWide).toContain("max-w-7xl");
    expect(containerContent).toContain("max-w-3xl");
    expect(containerTransactional).toContain("max-w-xl");
    expect(containerNarrow).toContain("max-w-md");
    // Cart and checkout both use containerWide (summary edge never jumps).
  });

  it("one card/summary/alert/chip geometry, radius <= lg", () => {
    expect(cardCls).toBe("rounded-lg border border-border bg-surface-raised p-3 sm:p-3.5 lg:p-4");
    expect(summaryCls).toContain(cardCls);
    expect(summaryCls).toContain("lg:sticky");
    expect(summaryCls).toContain("lg:max-h-");
    for (const tone of ["danger", "success", "warning", "info"] as const) {
      expect(alertCls(tone)).toContain(`border-${tone} bg-${tone}-surface`);
      expect(alertCls(tone)).toContain("rounded-lg border px-3 py-2 text-sm");
    }
    expect(chipCls(true)).toContain("bg-brand");
    expect(chipCls(false)).toContain("border-border-strong");
    expect(filterChipCls).toContain("bg-surface");
    for (const c of [cardCls, chipCls(), filterChipCls, alertCls("danger")]) {
      expect(c).not.toMatch(/rounded-(xl|2xl|full)/);
    }
  });

  it("controls share 40/44px height; numbers are tabular; breadcrumb compact", () => {
    expect(qtyBtnCls).toContain("h-10 w-10");
    expect(qtyBtnCls).toContain("md:h-11 md:w-11");
    expect(numCls).toBe("tabular-nums");
    expect(breadcrumbLinkCls).toContain("min-h-10");
    expect(textareaCls).toContain("!h-auto");
    expect(toolbarStickyCls).toContain("sticky");
    expect(toolbarStickyCls).toContain("z-(--z-toolbar)");
  });
});

describe("per-page skeletons mirror page geometry", () => {
  const cases: [string, () => React.ReactElement, string[]][] = [
    ["home", HomePageSkeleton, ["max-w-7xl", "min-h-[21rem]", "grid-cols-3"]],
    ["shop", ShopPageSkeleton, ["max-w-7xl", "lg:grid-cols-[240px_minmax(0,1fr)]", "xl:grid-cols-4"]],
    ["search", SearchPageSkeleton, ["max-w-7xl", "h-10"]],
    ["wishlist", WishlistPageSkeleton, ["max-w-7xl", "xl:grid-cols-5"]],
    ["product", ProductPageSkeleton, ["lg:grid-cols-[minmax(0,36rem)_minmax(0,30rem)]", "-mx-4"]],
    ["cart", CartPageSkeleton, ["lg:grid-cols-[minmax(0,1fr)_380px]", "w-[72px]"]],
    ["checkout", CheckoutPageSkeleton, ["max-w-7xl", "lg:grid-cols-[minmax(0,1fr)_380px]"]],
    ["account", AccountPageSkeleton, ["max-w-sm", "h-11"]],
    ["track order", TrackOrderPageSkeleton, ["max-w-md"]],
    ["order", OrderPageSkeleton, ["max-w-xl"]],
    ["contact", ContactPageSkeleton, ["max-w-3xl", "max-w-xl"]],
    ["cms", CmsPageSkeleton, ["max-w-3xl", "max-w-[65ch]"]],
  ];
  for (const [name, Component, needles] of cases) {
    it(`${name} skeleton`, () => {
      const html = renderToString(createElement(Component));
      expect(html).toContain('role="status"');
      expect(html).toContain("bg-surface-hover");
      for (const n of needles) expect(html).toContain(n);
    });
  }
});
