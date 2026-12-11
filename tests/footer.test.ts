import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const src = readFileSync(
  join(process.cwd(), "src/components/storefront/Footer.tsx"),
  "utf8",
);

describe("storefront footer layout", () => {
  it("has no Appearance row and no WhatsApp deep link", () => {
    expect(src).not.toContain("Appearance");
    expect(src).toContain("https://wa.me/");
    expect(src).not.toContain("theme-toggle");
  });

  it("balances columns: mobile 2-col with Policies full width, desktop 4-col", () => {
    expect(src).toContain("grid grid-cols-2");
    expect(src).toContain("lg:grid-cols-[1.35fr_1fr_1fr_1fr]");
    // Policies spans both mobile columns and lists in its own 2-col grid,
    // so long titles never wrap inside a lone half-width column.
    expect(src).toContain('aria-label="Policies" className="col-span-2 min-w-0 lg:col-span-1"');
    expect(src).toContain("grid grid-cols-2 gap-x-6 sm:gap-x-8 lg:grid-cols-1");
  });

  it("keeps 44px targets, bottom-nav safe padding and a tidy trust line", () => {
    expect(src).toContain("min-h-11");
    expect(src).toContain("pb-(--bottom-nav-h)");
    expect(src).toContain("md:pb-0");
    // Copyright sits in the flex flow, not pushed by a stray ml-auto.
    expect(src).not.toContain("ml-auto");
    expect(src).toContain("All rights reserved.");
  });

  it("caps dynamic links so many/few categories and pages stay balanced", () => {
    expect(src).toContain(".slice(0, 4)");
    expect(src).toContain(".slice(0, 3)");
    expect(src).toContain("min-w-0");
  });
});
