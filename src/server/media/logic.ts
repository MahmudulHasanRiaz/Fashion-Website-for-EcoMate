/** Pure media-library logic (unit-tested): upload validation, storage-key
 *  derivation, usage/delete decisions, display formatting. No DB/IO here. */

export const MAX_MEDIA_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_MEDIA_FILES_PER_UPLOAD = 10;
/** Magic-byte detected types only — SVG is deliberately absent (scriptable). */
export const ALLOWED_IMAGE_MIMES = [
  "image/jpeg", "image/png", "image/webp", "image/gif", "image/avif",
] as const;

export function validateImageMeta(meta: {
  mime: string | null; sizeBytes: number;
  width?: number | null; height?: number | null;
}): string | null {
  if (!meta.mime || !(ALLOWED_IMAGE_MIMES as readonly string[]).includes(meta.mime))
    return "Only JPG, PNG, WebP, GIF or AVIF images are allowed (no SVG).";
  if (!Number.isFinite(meta.sizeBytes) || meta.sizeBytes <= 0)
    return "Image file is empty.";
  if (meta.sizeBytes > MAX_MEDIA_UPLOAD_BYTES)
    return "Image is too large (max 5 MB).";
  const { width, height } = meta;
  // Dimensions must be verifiable for EVERY allowed type (incl. AVIF):
  // unknown dimensions = rejected, never waved through (decode-bomb guard).
  if (width == null || height == null)
    return "Image dimensions could not be verified. Re-export the image and try again.";
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0)
    return "Image dimensions are invalid.";
  if (width > 8000 || height > 8000 || width * height > 40_000_000)
    return "Image dimensions are too large (max 8000px per side). Resize it and try again.";
  return null;
}

/** Object key for an uploaded-file URL: /uploads/x.jpg or
 *  https://cdn…/uploads/x.jpg -> uploads/x.jpg. Null for anything else
 *  (external URLs have no deletable object). */
export function storageKeyFromUrl(url: string): string | null {
  const m = /\/uploads\/([A-Za-z0-9][A-Za-z0-9._-]*)$/.exec(url.trim());
  if (!m || m[1]!.includes("..")) return null;
  return `uploads/${m[1]}`;
}

export function driverFromUrl(url: string): "local" | "r2" | "external" {
  if (url.startsWith("/uploads/")) return "local";
  return storageKeyFromUrl(url) ? "r2" : "external";
}

export interface MediaUsageRef { kind: string; label: string }
export interface MediaUsage { refs: MediaUsageRef[]; total: number }

/** Orphan-cleanup rule: a file still referenced anywhere is never deleted. */
export function canDeleteAsset(usage: MediaUsage): boolean {
  return usage.total === 0;
}

export function usageSummary(usage: MediaUsage): string {
  if (usage.total === 0) return "Not used anywhere";
  const kinds = [...new Set(usage.refs.map((r) => r.kind))];
  return `Used in ${usage.total} place${usage.total === 1 ? "" : "s"} (${kinds.join(", ")})`;
}

/** Escape LIKE wildcards so a URL containing %/_ matches literally. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export function sanitizeAlt(value: unknown): string | null {
  const s = typeof value === "string" ? value.trim().slice(0, 255) : "";
  return s || null;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDimensions(
  width: number | null | undefined, height: number | null | undefined,
): string {
  return width && height ? `${width}×${height}` : "—";
}

/** Dedupe picked URLs preserving order (product image attach). */
export function dedupeUrls(urls: string[], exclude: Iterable<string> = []): string[] {
  const seen = new Set(exclude);
  const out: string[] = [];
  for (const u of urls) {
    const v = u.trim();
    if (v && !seen.has(v)) { seen.add(v); out.push(v); }
  }
  return out;
}
