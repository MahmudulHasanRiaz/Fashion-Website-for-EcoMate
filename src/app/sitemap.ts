import type { MetadataRoute } from "next";
import { sitemapData } from "@/server/content/queries";
import { siteUrl } from "@/lib/seo";
/** Regenerated at most hourly; product/category/page URLs with real
 *  lastModified. Total stays under the 50k single-file cap (sitemapData
 *  bounds each source; the slice here is the hard guarantee), slugs are
 *  deduped, and static indexable routes are always present. */
export const revalidate = 3600;
const MAX_URLS = 49_000;
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const { products, pages, categories } = await sitemapData()
    .catch(() => ({ products: [], pages: [], categories: [] }));
  const seen = new Set<string>();
  const entry = (e: MetadataRoute.Sitemap[number]) => {
    if (seen.has(e.url)) return [];
    seen.add(e.url);
    return [e];
  };
  return [
    ...entry({ url: base, changeFrequency: "daily", priority: 1 }),
    ...entry({ url: `${base}/shop`, changeFrequency: "daily", priority: 0.9 }),
    ...entry({ url: `${base}/categories`, changeFrequency: "weekly", priority: 0.7 }),
    ...entry({ url: `${base}/contact`, changeFrequency: "monthly", priority: 0.5 }),
    ...categories.flatMap((c) => entry({
      url: `${base}/shop?category=${encodeURIComponent(c.slug)}`,
      lastModified: c.updatedAt, changeFrequency: "weekly" as const, priority: 0.7,
    })),
    ...products.flatMap((p) => entry({
      url: `${base}/product/${encodeURIComponent(p.slug)}`, lastModified: p.updatedAt,
      changeFrequency: "weekly" as const, priority: 0.8,
    })),
    ...pages.flatMap((p) => entry({
      url: `${base}/pages/${encodeURIComponent(p.slug)}`, lastModified: p.updatedAt,
      changeFrequency: "monthly" as const, priority: 0.5,
    })),
  ].slice(0, MAX_URLS);
}
