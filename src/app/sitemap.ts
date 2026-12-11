import type { MetadataRoute } from "next";
import { sitemapData } from "@/server/content/queries";
import { siteUrl } from "@/lib/seo";
/** Regenerated at most hourly; product/category/page URLs with real
 *  lastModified. Bounded in sitemapData (single-file 50k cap). */
export const revalidate = 3600;
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const { products, pages, categories } = await sitemapData()
    .catch(() => ({ products: [], pages: [], categories: [] }));
  return [
    { url: base, changeFrequency: "daily", priority: 1 },
    { url: `${base}/shop`, changeFrequency: "daily", priority: 0.9 },
    ...categories.map((c) => ({
      url: `${base}/shop?category=${encodeURIComponent(c.slug)}`,
      lastModified: c.updatedAt, changeFrequency: "weekly" as const, priority: 0.7,
    })),
    ...products.map((p) => ({
      url: `${base}/product/${p.slug}`, lastModified: p.updatedAt,
      changeFrequency: "weekly" as const, priority: 0.8,
    })),
    ...pages.map((p) => ({
      url: `${base}/pages/${p.slug}`, lastModified: p.updatedAt,
      changeFrequency: "monthly" as const, priority: 0.5,
    })),
  ];
}
