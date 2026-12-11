/** Pure input validators shared by admin actions + rendering (audit m1/m11). */

/** Pixel/analytics IDs: safe charset only, length-capped. Empty = unset. */
export const PIXEL_ID_RE = /^[A-Za-z0-9-]{4,64}$/;
export function validPixelId(v: string): boolean {
  return v === "" || PIXEL_ID_RE.test(v);
}
export function sanitizePixelId(v: unknown): string {
  const s = typeof v === "string" ? v.trim() : "";
  return validPixelId(s) ? s : "";
}

/** Per-platform tracking ID formats, validated BEFORE any script/URL
 *  interpolation. Meta Pixel IDs are numeric, GA4 measurement IDs are
 *  G-…, TikTok pixel IDs are alphanumeric. Anything else is rejected at
 *  save time and stripped at load time (legacy/bad stored values never
 *  reach a <script>). Empty = unset. */
export const TRACKING_ID_RES = {
  metaPixelId: /^\d{5,20}$/,
  tiktokPixelId: /^[A-Za-z0-9]{10,32}$/,
  ga4Id: /^G-[A-Za-z0-9]{4,20}$/,
} as const;
export type TrackingIdKind = keyof typeof TRACKING_ID_RES;
export function validTrackingId(kind: TrackingIdKind, v: string): boolean {
  return v === "" || TRACKING_ID_RES[kind].test(v);
}
export function sanitizeTrackingIds(raw: unknown): Record<TrackingIdKind, string> {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const pick = (kind: TrackingIdKind) => {
    const v = typeof r[kind] === "string" ? (r[kind] as string).trim() : "";
    return validTrackingId(kind, v) ? v : "";
  };
  return { metaPixelId: pick("metaPixelId"), tiktokPixelId: pick("tiktokPixelId"), ga4Id: pick("ga4Id") };
}

/** Escape LIKE wildcards (% _) and the escape char itself so user search
 *  text matches literally (MySQL default escape is backslash). */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** Content-block link: relative path or https URL only (no data:/javascript:/protocol-relative). */
export function validContentLink(v: string): boolean {
  if (!v) return true;
  if (v.startsWith("/") && !v.startsWith("//")) return !/[\s\\]/.test(v);
  try { return new URL(v).protocol === "https:"; } catch { return false; }
}
export function sanitizeContentLink(v: unknown): string | null {
  const s = typeof v === "string" ? v.trim().slice(0, 512) : "";
  return s && validContentLink(s) ? s : null;
}

/** Merchant-supplied image URL (product imageUrl, logo, favicon, category
 *  image): local /uploads, /demo or /brand path, or public https URL. No data:
 *  URIs, no http (mixed content / cleartext), no protocol-relative. */
export function validImageUrl(v: string): boolean {
  if (!v) return true;
  if (/^\/(uploads|demo|brand)\//.test(v)) return !/[\s\\]/.test(v) && !v.includes("..");
  try {
    const u = new URL(v);
    if (u.protocol !== "https:") return false;
    const host = u.hostname.toLowerCase();
    if (host === "localhost" || host.endsWith(".local")) return false;
    return true;
  } catch { return false; }
}
export function sanitizeImageUrl(v: unknown): string {
  const s = typeof v === "string" ? v.trim().slice(0, 2048) : "";
  return s && validImageUrl(s) ? s : "";
}

/** Mask a phone for staff-scope lists: keep first 4 + last 2 digits. */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7) return "••••";
  return `${phone.slice(0, 4)}••••${digits.slice(-2)}`;
}
