/** Curated font set actually loaded via next/font in app/layout.tsx.
 *  The admin setting stores one of these ids — never free text. */
export const FONT_OPTIONS = [
  { value: "inter", label: "Inter — clean modern" },
  { value: "manrope", label: "Manrope — soft geometric" },
  { value: "dm-sans", label: "DM Sans — friendly compact" },
  { value: "fraunces", label: "Fraunces + Inter — editorial serif headings" },
  { value: "playfair", label: "Playfair Display + Inter — classic fashion serif" },
  { value: "system", label: "System — device font, fastest" },
] as const;
export type FontId = (typeof FONT_OPTIONS)[number]["value"];
/** Map legacy free-text values ("Inter, system-ui, sans-serif") to an id. */
export function normalizeFont(value: unknown): FontId {
  const v = String(value ?? "").toLowerCase();
  if (v.includes("fraunces")) return "fraunces";
  if (v.includes("playfair")) return "playfair";
  if (v.includes("manrope")) return "manrope";
  if (v.includes("dm sans") || v.includes("dm-sans")) return "dm-sans";
  if (v.includes("system") && !v.includes("inter")) return "system";
  const exact = FONT_OPTIONS.find((o) => o.value === v.trim());
  return exact ? exact.value : "inter";
}
