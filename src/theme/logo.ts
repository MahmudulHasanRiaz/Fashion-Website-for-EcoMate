/**
 * Brand logo model — pure, shared by settings loading, admin, rendering
 * and the demo seed.
 *
 * Two separate assets: the wide `logo` (name inside the artwork) and the
 * square `favicon` (icon; also the browser/PWA icon). Each has an optional
 * dark-mode variant; empty dark = reuse the light asset in both modes.
 * `logoMode` picks how the header shows the brand:
 *   "logo"      wide logo only
 *   "icon-name" icon/favicon + business name side by side
 *   "name"      business name only
 */
export type LogoMode = "logo" | "icon-name" | "name";

export interface BrandLogoSettings {
  logo: string;
  logoDark: string;
  favicon: string;
  faviconDark: string;
  logoMode: LogoMode;
}

export const LOGO_MODE_OPTIONS: { value: LogoMode; label: string; hint: string }[] = [
  { value: "logo", label: "Logo only", hint: "Wide logo with the name inside it" },
  { value: "icon-name", label: "Icon + name", hint: "Square icon beside the business name" },
  { value: "name", label: "Name only", hint: "Business name as text, no image" },
];

const isMode = (v: unknown): v is LogoMode =>
  v === "logo" || v === "icon-name" || v === "name";

/** Stored mode if valid; legacy stores (no mode saved) infer from assets:
 *  a saved wide logo shows, else an icon, else the name. */
export function normalizeLogoMode(
  value: unknown,
  assets: { logo?: string; favicon?: string },
): LogoMode {
  if (isMode(value)) return value;
  if (assets.logo) return "logo";
  if (assets.favicon) return "icon-name";
  return "name";
}

/** Mode that can actually render with the assets present — a chosen mode
 *  whose asset was removed degrades gracefully instead of showing a
 *  broken image or an empty header. */
export function resolveLogoDisplay(s: BrandLogoSettings): LogoMode {
  if (s.logoMode === "logo") return s.logo ? "logo" : s.favicon ? "icon-name" : "name";
  if (s.logoMode === "icon-name") return s.favicon ? "icon-name" : "name";
  return "name";
}

/** Coerce an untrusted stored theme fragment into clean logo settings. */
export function normalizeBrandLogo(raw: Record<string, unknown>): BrandLogoSettings {
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const logo = str(raw.logo);
  const favicon = str(raw.favicon);
  return {
    logo,
    logoDark: str(raw.logoDark),
    favicon,
    faviconDark: str(raw.faviconDark),
    logoMode: normalizeLogoMode(raw.logoMode, { logo, favicon }),
  };
}

/** Bundled example brand (public/brand/*.svg) seeded with demo data so the
 *  logo setup is visible out of the box. */
export const DEMO_BRAND: BrandLogoSettings & { storeName: string } = {
  storeName: "Eco Fashion",
  logo: "/brand/eco-fashion-logo.svg",
  logoDark: "/brand/eco-fashion-logo-dark.svg",
  favicon: "/brand/eco-fashion-favicon.svg",
  faviconDark: "/brand/eco-fashion-favicon.svg",
  logoMode: "logo",
};

/**
 * Insert-only demo brand patch: fills only empty logo fields (and an unset
 * mode), never overwrites anything the merchant configured. The store name
 * is set only when still unset/the starter default. Returns null when
 * there is nothing to fill.
 */
export function planDemoBrand(
  existingTheme: Record<string, unknown> | null,
  existingStoreName: string | null,
): { theme: Record<string, unknown>; storeName?: string } | null {
  const theme = { ...(existingTheme ?? {}) };
  let changed = false;
  const logoWasEmpty = !(typeof theme.logo === "string" && theme.logo.trim());
  for (const key of ["logo", "logoDark", "favicon", "faviconDark"] as const) {
    if (typeof theme[key] !== "string" || !theme[key]) {
      theme[key] = DEMO_BRAND[key];
      changed = true;
    }
  }
  // Mode "name" with no logo was the old default, not a merchant choice
  // to hide a logo they never had: switch to showing the demo logo.
  if (!isMode(theme.logoMode) || (logoWasEmpty && theme.logoMode === "name")) {
    theme.logoMode = DEMO_BRAND.logoMode;
    changed = true;
  }
  const storeName =
    !existingStoreName || existingStoreName === "Fashion Store"
      ? DEMO_BRAND.storeName
      : undefined;
  if (!changed && !storeName) return null;
  return { theme, ...(storeName ? { storeName } : {}) };
}

/** Remove-demo counterpart: clear only fields still holding the exact demo
 *  values, so a merchant's own logo survives demo removal. Null = no-op. */
export function stripDemoBrand(
  existingTheme: Record<string, unknown> | null,
): Record<string, unknown> | null {
  if (!existingTheme) return null;
  const theme = { ...existingTheme };
  let changed = false;
  for (const key of ["logo", "logoDark", "favicon", "faviconDark"] as const) {
    if (theme[key] === DEMO_BRAND[key]) {
      theme[key] = "";
      changed = true;
    }
  }
  if (changed && theme.logoMode === DEMO_BRAND.logoMode) theme.logoMode = "name";
  return changed ? theme : null;
}
