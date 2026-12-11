import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEMO_BRAND, normalizeBrandLogo, normalizeLogoMode, planDemoBrand,
  resolveLogoDisplay, stripDemoBrand, type BrandLogoSettings,
} from "@/theme/logo";
import { sanitizeImageUrl } from "@/lib/validate";

const read = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8");
const brand = (over: Partial<BrandLogoSettings>): BrandLogoSettings => ({
  logo: "", logoDark: "", favicon: "", faviconDark: "", logoMode: "name", ...over,
});

describe("logo mode defaults (legacy stores)", () => {
  it("infers mode from saved assets when no mode was stored", () => {
    expect(normalizeLogoMode(undefined, { logo: "/uploads/l.png" })).toBe("logo");
    expect(normalizeLogoMode(undefined, { favicon: "/uploads/i.png" })).toBe("icon-name");
    expect(normalizeLogoMode(undefined, {})).toBe("name");
    expect(normalizeLogoMode("bogus", { logo: "/x.png" })).toBe("logo");
  });
  it("keeps an explicit mode even without assets", () => {
    expect(normalizeLogoMode("name", { logo: "/x.png" })).toBe("name");
    expect(normalizeLogoMode("icon-name", {})).toBe("icon-name");
  });
  it("normalizeBrandLogo coerces junk to empty strings", () => {
    expect(normalizeBrandLogo({ logo: 42, favicon: null })).toEqual(brand({}));
    expect(normalizeBrandLogo({ logo: "/brand/a.svg", logoMode: "logo" }).logoMode).toBe("logo");
  });
});

describe("resolveLogoDisplay fallbacks", () => {
  it("renders each mode when its asset exists", () => {
    expect(resolveLogoDisplay(brand({ logoMode: "logo", logo: "/l.png" }))).toBe("logo");
    expect(resolveLogoDisplay(brand({ logoMode: "icon-name", favicon: "/i.png" }))).toBe("icon-name");
    expect(resolveLogoDisplay(brand({ logoMode: "name", logo: "/l.png" }))).toBe("name");
  });
  it("degrades gracefully when the chosen asset is removed", () => {
    expect(resolveLogoDisplay(brand({ logoMode: "logo", favicon: "/i.png" }))).toBe("icon-name");
    expect(resolveLogoDisplay(brand({ logoMode: "logo" }))).toBe("name");
    expect(resolveLogoDisplay(brand({ logoMode: "icon-name", logo: "/l.png" }))).toBe("name");
  });
});

describe("demo Eco Fashion brand seed (insert-only)", () => {
  it("fills a fresh store completely, incl. store name", () => {
    const patch = planDemoBrand(null, null);
    expect(patch?.storeName).toBe("Eco Fashion");
    expect(patch?.theme).toMatchObject({
      logo: DEMO_BRAND.logo, logoDark: DEMO_BRAND.logoDark,
      favicon: DEMO_BRAND.favicon, logoMode: "logo",
    });
  });
  it("never overwrites merchant brand, mode or store name", () => {
    const patch = planDemoBrand(
      { logo: "/uploads/mine.png", logoMode: "name", brandColor: "#123456" },
      "Aranya Fashion",
    );
    expect(patch?.storeName).toBeUndefined();
    expect(patch?.theme.logo).toBe("/uploads/mine.png");
    expect(patch?.theme.logoMode).toBe("name");
    expect(patch?.theme.brandColor).toBe("#123456");
    // Only the still-empty fields are filled.
    expect(patch?.theme.favicon).toBe(DEMO_BRAND.favicon);
  });
  it("existing DB: mode name + no logo upgrades to showing demo logo", () => {
    const patch = planDemoBrand({ logo: "", logoMode: "name" }, "Eco Fashion");
    expect(patch?.theme.logo).toBe(DEMO_BRAND.logo);
    expect(patch?.theme.logoMode).toBe("logo");
  });
  it("is a no-op once fully configured (idempotent)", () => {
    const full = { ...DEMO_BRAND };
    expect(planDemoBrand(full, "Eco Fashion")).toBeNull();
  });
  it("stripDemoBrand clears only exact demo values", () => {
    const stripped = stripDemoBrand({ ...DEMO_BRAND, brandColor: "#111111" });
    expect(stripped).toMatchObject({ logo: "", favicon: "", logoMode: "name", brandColor: "#111111" });
    expect(stripDemoBrand({ logo: "/uploads/mine.png" })).toBeNull();
    expect(stripDemoBrand(null)).toBeNull();
  });
  it("bundled demo assets exist and are valid SVG", () => {
    for (const url of [DEMO_BRAND.logo, DEMO_BRAND.logoDark, DEMO_BRAND.favicon,
      "/brand/eco-fashion-icon.svg", "/brand/eco-fashion-icon-dark.svg"]) {
      const file = path.join(process.cwd(), "public", url);
      expect(existsSync(file), url).toBe(true);
      const svg = readFileSync(file, "utf8");
      expect(svg).toContain("<svg");
      expect(svg).toContain("viewBox=");
      expect(svg).not.toContain("<script");
    }
    expect(read("public/brand/eco-fashion-logo.svg")).toContain("Eco");
    expect(read("public/brand/eco-fashion-logo.svg")).toContain("Fashion");
  });
  it("demo asset URLs survive image-url sanitising (admin save round-trip)", () => {
    expect(sanitizeImageUrl(DEMO_BRAND.logo)).toBe(DEMO_BRAND.logo);
    expect(sanitizeImageUrl("/brand/../secret")).toBe("");
  });
});

describe("brand wiring", () => {
  it("header, drawer, footer, admin and login render the shared lockup", () => {
    expect(read("src/components/storefront/Header.tsx")).toContain("<BrandLogo");
    expect(read("src/components/storefront/Footer.tsx")).toContain("<BrandLogo");
    expect(read("src/components/admin/AdminShell.tsx")).toContain("<BrandLogo");
    expect(read("src/components/admin/AdminShell.tsx")).toContain("<BrandIcon");
    expect(read("src/app/admin/login/layout.tsx")).toContain("<BrandLogo");
    expect(read("src/app/(storefront)/layout.tsx")).toContain("brand={config.theme}");
  });
  it("lockup is height-constrained, aspect-preserved, truncating, dark-aware", () => {
    const c = read("src/components/brand/BrandLogo.tsx");
    expect(c).toContain("object-contain");
    expect(c).toContain("w-auto");
    expect(c).toContain("truncate");
    expect(c).toContain("dark:hidden");
    expect(c).toContain("dark:block");
    expect(c).not.toContain("object-fill");
  });
  it("admin theme saves mode + light/dark wide logo and icon", () => {
    const actions = read("src/server/admin/actions.ts");
    for (const f of ["logo", "logoDark", "favicon", "faviconDark", "logoMode"]) {
      expect(actions).toContain(f);
    }
    const settings = read("src/app/admin/(panel)/settings/page.tsx");
    for (const f of ["logoFile", "logoDarkFile", "faviconFile", "faviconDarkFile", "LogoModeFields"]) {
      expect(settings).toContain(f);
    }
  });
  it("favicon feeds document icons and the PWA manifest", () => {
    expect(read("src/app/layout.tsx")).toContain("config.theme.favicon");
    const manifest = read("src/app/manifest.ts");
    expect(manifest).toContain("config.theme.favicon");
    expect(manifest).toContain("image/svg+xml");
  });
  it("demo seed applies the brand insert-only", () => {
    const seed = read("src/server/demo/seed-demo.ts");
    expect(seed).toContain("planDemoBrand");
    expect(seed).toContain("seedDemoBrand");
  });
});
