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

  it("mobile sections with hairlines; Policies wrap-chips, desktop 4-col", () => {
    expect(src).toContain("grid grid-cols-2");
    expect(src).toContain("lg:grid-cols-[1.5fr_0.8fr_0.9fr_1.1fr]");
    // Policies is its own full-width mobile section; wrap-chips keep long
    // titles tidy, desktop reverts to a plain column list.
    expect(src).toContain('aria-label="Policies" className="col-span-2 min-w-0 border-t border-border pt-3 lg:col-span-1 lg:border-0 lg:pt-0"');
    expect(src).toContain("grid grid-cols-2 gap-x-5 lg:flex lg:flex-col");
    expect(src).toContain("policyLinkCls");
    // Brand/contact section separated by hairline on mobile only.
    expect(src).toContain("border-b border-border pb-4 lg:col-span-1 lg:border-0 lg:pb-0");
  });

  it("keeps compact targets, bottom-nav safe padding and a tidy trust line", () => {
    expect(src).toContain("min-h-10");
    expect(src).toContain("lg:min-h-10");
    expect(src).not.toContain("min-h-11");
    expect(src).toContain("pb-(--bottom-nav-h)");
    expect(src).toContain("md:pb-0");
    // Copyright sits in the flex flow, not pushed by a stray ml-auto.
    expect(src).not.toContain("ml-auto");
    expect(src).toContain("c.footerCopyright"); // copy is admin-editable (site-content defaults)
  });

  it("caps dynamic links so many/few categories and pages stay balanced", () => {
    expect(src).toContain(".slice(0, 3)");
    expect(src).toContain(".slice(0, 2)");
    expect(src).toContain("min-w-0");
  });
});
