/** Canonical site origin for SEO (sitemap/robots/OG/JSON-LD).
 *  NEXT_PUBLIC_SITE_URL is the documented source; trailing slash trimmed.
 *  Relative paths stay relative in metadata (metadataBase resolves them). */
export function siteUrl(env: Record<string, string | undefined> = process.env): string {
  const raw = env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!raw) return "http://localhost:3000";
  try {
    const u = new URL(raw);
    return u.origin + (u.pathname === "/" ? "" : u.pathname.replace(/\/$/, ""));
  } catch {
    return "http://localhost:3000";
  }
}
export function absoluteUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${siteUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}
/** JSON-LD safe serialisation (no </script> break-out). */
export const jsonLd = (data: unknown): string =>
  JSON.stringify(data).replaceAll("<", "\\u003c");
export const NOINDEX = { index: false, follow: false } as const;
