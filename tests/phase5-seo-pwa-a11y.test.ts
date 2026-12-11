import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { absoluteUrl, jsonLd, siteUrl } from "@/lib/seo";
import { dhakaDateTimeLocal, formatDhakaDate, parseDhakaDateTimeLocal } from "@/lib/date";

const read = (f: string) => readFileSync(path.join(process.cwd(), f), "utf8");

describe("SEO origin + JSON-LD safety", () => {
  it("siteUrl trims and falls back", () => {
    expect(siteUrl({ NEXT_PUBLIC_SITE_URL: "https://shop.example.com/" })).toBe("https://shop.example.com");
    expect(siteUrl({})).toBe("http://localhost:3000");
    expect(siteUrl({ NEXT_PUBLIC_SITE_URL: "not a url" })).toBe("http://localhost:3000");
  });
  it("jsonLd cannot break out of script", () => {
    expect(jsonLd({ x: "</script>" })).not.toContain("</script>");
    expect(absoluteUrl("https://cdn.example.com/a.jpg")).toBe("https://cdn.example.com/a.jpg");
  });
  it("private surfaces are noindex and robots-disallowed", () => {
    for (const f of ["src/app/(storefront)/search/page.tsx", "src/app/(storefront)/cart/layout.tsx",
      "src/app/(storefront)/account/layout.tsx", "src/app/(storefront)/checkout/page.tsx",
      "src/app/admin/(panel)/layout.tsx", "src/app/setup/layout.tsx"]) {
      expect(read(f), f).toContain("index: false");
    }
    const robots = read("src/app/robots.ts");
    for (const p of ["/admin", "/checkout", "/account", "/search"]) expect(robots).toContain(`"${p}"`);
  });
  it("PDP uses admin SEO fields, canonical, OG and breadcrumb schema", () => {
    const pdp = read("src/app/(storefront)/product/[slug]/page.tsx");
    expect(pdp).toContain("p.seoTitle");
    expect(pdp).toContain("alternates: { canonical: url }");
    expect(pdp).toContain("BreadcrumbList");
    expect(pdp).toContain("recordProductView(product.id)");
  });
  it("sitemap includes categories and is cached", () => {
    const sm = read("src/app/sitemap.ts");
    expect(sm).toContain("categories.flatMap");
    expect(sm).toContain("export const revalidate = 3600");
  });
});

describe("PWA manifest + icons", () => {
  it("192/512/maskable icons exist and are declared", () => {
    for (const f of ["public/icons/icon-192.png", "public/icons/icon-512.png", "public/icons/icon-maskable-512.png"]) {
      expect(existsSync(path.join(process.cwd(), f)), f).toBe(true);
    }
    const manifest = read("src/app/manifest.ts");
    expect(manifest).toContain('"192x192"');
    expect(manifest).toContain('purpose: "maskable"');
  });
  it("SW is versioned with offline fallback", () => {
    const sw = read("public/sw.js");
    expect(sw).toContain('VERSION = "v3"'); // v3 evicts old demo placeholder SVGs
    expect(sw).toContain("/offline.html");
    expect(existsSync(path.join(process.cwd(), "public/offline.html"))).toBe(true);
  });
});

describe("Asia/Dhaka dates", () => {
  it("formats in Dhaka regardless of server TZ", () => {
    // 2026-01-01T20:00Z is already 2 Jan in Dhaka (UTC+6).
    expect(formatDhakaDate("2026-01-01T20:00:00Z")).toContain("2 Jan 2026");
  });
  it("datetime-local round-trips as Dhaka wall time", () => {
    const utc = parseDhakaDateTimeLocal("2026-06-15T10:30")!;
    expect(utc.toISOString()).toBe("2026-06-15T04:30:00.000Z");
    expect(dhakaDateTimeLocal(utc)).toBe("2026-06-15T10:30");
    expect(parseDhakaDateTimeLocal("junk")).toBeNull();
  });
});

describe("a11y + consent", () => {
  it("skip links target main landmarks", () => {
    expect(read("src/app/(storefront)/layout.tsx")).toContain('href="#main-content"');
    expect(read("src/components/admin/AdminShell.tsx")).toContain('href="#admin-main"');
  });
  it("rating stars have screen-reader text", () => {
    expect(read("src/app/(storefront)/product/[slug]/page.tsx")).toContain("out of 5 stars");
  });
  it("consent-mode defaults deny ad user data/personalisation", () => {
    const pixels = read("src/components/storefront/TrackingPixels.tsx");
    expect(pixels).toContain("ad_user_data:'denied'");
    expect(pixels).toContain("ad_personalization:'denied'");
  });
  it("invoice has @page print rules and scope headers", () => {
    expect(read("src/app/globals.css")).toContain("@page { size: A4");
    expect(read("src/app/admin/(panel)/orders/[number]/invoice/page.tsx")).toContain('scope="col"');
  });
});
