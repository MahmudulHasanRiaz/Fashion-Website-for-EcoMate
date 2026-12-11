/**
 * Pure hero helpers shared by server pages and the client carousel.
 * MUST stay out of the "use client" HeroCarousel module: server
 * components calling a function exported from a client module throw
 * at runtime ("Attempted to call ... from the server"), which crashed
 * the homepage after redeploy (digest 2683717561).
 */
export interface HeroContent {
  fallbackTitle: string; fallbackBody: string;
  ctaShopNow: string; ctaSale: string; ctaCollection: string; ctaCategories: string;
}
export const DEFAULT_HERO_CONTENT: HeroContent = {
  fallbackTitle: "Wear it your way",
  fallbackBody: "Fresh fashion at {store}. Cash on delivery, easy size exchange.",
  ctaShopNow: "Shop now", ctaSale: "Shop sale",
  ctaCollection: "Shop the collection", ctaCategories: "Browse categories",
};

/** Headline size follows length so long headlines wrap gracefully. Pure. */
export function heroTitleClass(title: string): string {
  const len = title.trim().length;
  if (len <= 30) return "text-display";
  if (len <= 60) return "text-[clamp(1.75rem,5vw,2.75rem)] leading-[1.15]";
  return "text-[clamp(1.5rem,4.5vw,2.25rem)] leading-[1.2]";
}

/** CTA label follows the destination instead of generic "Shop now". Pure. */
export function heroCtaLabel(link: string | null, labels: HeroContent = DEFAULT_HERO_CONTENT): string {
  if (!link) return labels.ctaShopNow;
  if (/[?&]sale=1\b/.test(link)) return labels.ctaSale;
  if (/[?&]category=/.test(link)) return labels.ctaCollection;
  if (/[?&]tag=/.test(link)) return labels.ctaCollection;
  if (link.startsWith("/categories")) return labels.ctaCategories;
  return labels.ctaShopNow;
}

/**
 * Bundled demo placeholders (/demo/*.svg) are product-card art, never hero
 * art: older copies baked the product name into the SVG, which showed
 * through behind the headline/subtitle. Treat them as "no image" so the
 * gradient panel renders instead. Real merchant uploads/URLs untouched.
 */
export function heroImageSrc(image: string | null | undefined): string | null {
  if (!image) return null;
  let path = image.trim();
  try { path = new URL(path, "https://store.invalid").pathname; } catch { /* keep raw */ }
  return path.startsWith("/demo/") ? null : image;
}
