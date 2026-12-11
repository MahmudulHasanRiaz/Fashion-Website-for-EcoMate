import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  DEFAULT_SITE_CONTENT,
  SITE_CONTENT_FIELDS,
  SITE_CONTENT_GROUPS,
  fillTemplate,
  mergeSiteContent,
} from "@/features/content/site-content";
import { heroCtaLabel, heroImageSrc } from "@/features/content/hero";
import { DEMO_BLOCKS } from "@/server/demo/seed-demo";
import { deliverySummaryLines } from "@/features/checkout/ux";
import { DEFAULT_SHIPPING } from "@/commerce/shipping";

describe("site content defaults / no-overwrite", () => {
  it("no stored value = seeded defaults", () => {
    expect(mergeSiteContent(undefined)).toEqual(DEFAULT_SITE_CONTENT);
    expect(mergeSiteContent(null)).toEqual(DEFAULT_SITE_CONTENT);
    expect(mergeSiteContent("garbage")).toEqual(DEFAULT_SITE_CONTENT);
  });

  it("merchant edits always win over defaults", () => {
    const merged = mergeSiteContent({ trustCodTitle: "COD available", footerTagline: "Ours." });
    expect(merged.trustCodTitle).toBe("COD available");
    expect(merged.footerTagline).toBe("Ours.");
    // Untouched fields keep their defaults.
    expect(merged.trustExchangeTitle).toBe(DEFAULT_SITE_CONTENT.trustExchangeTitle);
  });

  it("deliberately emptied field stays empty (element hides, never refilled)", () => {
    const merged = mergeSiteContent({ announcementText: "", trustCodTitle: "", footerCopyright: "" });
    expect(merged.announcementText).toBe("");
    expect(merged.trustCodTitle).toBe("");
    expect(merged.footerCopyright).toBe("");
  });

  it("non-string stored garbage falls back per-field, unknown keys ignored", () => {
    const merged = mergeSiteContent({ trustCodTitle: 42, nope: "x" } as unknown);
    expect(merged.trustCodTitle).toBe(DEFAULT_SITE_CONTENT.trustCodTitle);
    expect(merged).not.toHaveProperty("nope");
  });

  it("admin registry covers every field exactly once, grouped and labelled", () => {
    const keys = SITE_CONTENT_FIELDS.map((f) => f.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect([...keys].sort()).toEqual(Object.keys(DEFAULT_SITE_CONTENT).sort());
    for (const group of SITE_CONTENT_GROUPS) {
      expect(group.title.length).toBeGreaterThan(0);
      expect(group.fields.length).toBeGreaterThan(0);
      for (const field of group.fields) {
        expect(field.label.length).toBeGreaterThan(0);
        expect(field.maxLength).toBeGreaterThan(0);
        expect(DEFAULT_SITE_CONTENT[field.key].length).toBeLessThanOrEqual(field.maxLength);
      }
    }
  });

  it("fillTemplate fills known placeholders, leaves unknown ones", () => {
    expect(fillTemplate("© {year} {store}.", { year: 2026, store: "Aranya" }))
      .toBe("© 2026 Aranya.");
    expect(fillTemplate("Free over {amount}", { amount: "৳2,000" })).toBe("Free over ৳2,000");
    expect(fillTemplate("{missing}", {})).toBe("{missing}");
  });
});

describe("hero placeholder overlap root fix", () => {
  it("demo placeholder images never render behind hero copy", () => {
    expect(heroImageSrc("/demo/summer-midi-dress-1.svg")).toBeNull();
    expect(heroImageSrc("/demo/premium-panjabi-ivory-1.svg")).toBeNull();
    // Any host: a copied demo placeholder must not become hero art either.
    expect(heroImageSrc("https://cdn.example.com/demo/x.svg")).toBeNull();
    expect(heroImageSrc("/uploads/hero.jpg")).toBe("/uploads/hero.jpg");
    expect(heroImageSrc("https://cdn.example.com/hero.jpg")).toBe("https://cdn.example.com/hero.jpg");
    expect(heroImageSrc(null)).toBeNull();
    expect(heroImageSrc("")).toBeNull();
  });

  it("seeded hero blocks carry no demo image", () => {
    for (const [type, , , , image] of DEMO_BLOCKS) {
      if (type === "hero") expect(image).toBeUndefined();
    }
  });

  it("bundled demo SVGs contain no text elements", () => {
    const dir = join(process.cwd(), "public/demo");
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".svg"))) {
      expect(readFileSync(join(dir, file), "utf8"), file).not.toContain("<text");
    }
  });

  it("hero CTA labels come from site content when provided", () => {
    const labels = {
      fallbackTitle: "T", fallbackBody: "B", ctaShopNow: "Buy",
      ctaSale: "Sale!", ctaCollection: "See it", ctaCategories: "All",
    };
    expect(heroCtaLabel("/shop", labels)).toBe("Buy");
    expect(heroCtaLabel("/shop?sale=1", labels)).toBe("Sale!");
    expect(heroCtaLabel("/categories", labels)).toBe("All");
    expect(heroCtaLabel("/shop")).toBe("Shop now"); // seeded default
  });
});

describe("delivery/COD lines from site content", () => {
  const fmt = (poisha: number) => `৳${poisha / 100}`;
  it("defaults keep seeded wording", () => {
    const lines = deliverySummaryLines(DEFAULT_SHIPPING, { codEnabled: true, format: fmt });
    expect(lines.join(" ")).toContain("1–2 days"); // ETA generated from shipping settings
    expect(lines).toContain(DEFAULT_SITE_CONTENT.codLine);
  });
  it("merchant wording wins; empty hides the line", () => {
    const lines = deliverySummaryLines(DEFAULT_SHIPPING, {
      codEnabled: true, format: fmt,
      content: { deliveryEta: "2–3 days", codLine: "" },
    });
    expect(lines).toContain("2–3 days");
    expect(lines.some((l) => l.includes("Cash on delivery"))).toBe(false);
  });
});
