import { and, asc, desc, eq, or } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/server/db";
import { categories, cmsPages, contentBlocks, products, reviews, sizeCharts } from "@/server/db/schema";
import { unstable_cache } from "next/cache";

const activeBlocksUncached = async (type: string) => {
  if (!isDbConfigured()) return [];
  try {
    return await getDb().select().from(contentBlocks)
      .where(and(eq(contentBlocks.type, type), eq(contentBlocks.active, true)))
      .orderBy(asc(contentBlocks.sortOrder)).limit(100);
  } catch { return []; }
};
/** Homepage/content chrome: 60s data cache (see catalog queries note). */
export const activeBlocks = unstable_cache(activeBlocksUncached, ["active-blocks"], { revalidate: 60, tags: ["content"] });
const publishedPagesUncached = async () => {
  if (!isDbConfigured()) return [];
  try { return await getDb().select().from(cmsPages).where(eq(cmsPages.status, "published")).orderBy(asc(cmsPages.title)).limit(200); }
  catch { return []; }
};
export const publishedPages = unstable_cache(publishedPagesUncached, ["published-pages"], { revalidate: 60, tags: ["content"] });
export async function getPage(slug: string) {
  if (!isDbConfigured()) return null;
  const rows = await getDb().select().from(cmsPages)
    .where(and(eq(cmsPages.slug, slug), eq(cmsPages.status, "published"))).limit(1);
  return rows[0] ?? null;
}
export async function approvedReviews(productId: string) {
  if (!isDbConfigured()) return [];
  return getDb().select().from(reviews)
    .where(and(eq(reviews.productId, productId), eq(reviews.status, "approved")))
    .orderBy(desc(reviews.createdAt)).limit(50);
}
export async function sizeChartFor(productId: string, categorySlug: string | null) {
  if (!isDbConfigured()) return null;
  const db = getDb();
  const byProduct = await db.select().from(sizeCharts).where(eq(sizeCharts.productId, productId)).limit(1);
  if (byProduct[0]) return byProduct[0];
  if (!categorySlug) return null;
  const cats = await db.select().from(categories).where(eq(categories.slug, categorySlug)).limit(1);
  if (!cats[0]) return null;
  const byCategory = await db.select().from(sizeCharts).where(eq(sizeCharts.categoryId, cats[0].id)).limit(1);
  return byCategory[0] ?? null;
}
/** Sitemap rows, bounded: a single sitemap file holds 50k URLs; cap well
 *  under that and order by recency so the cap drops the stalest first. */
export const SITEMAP_LIMIT = 42000;
export async function sitemapData() {
  const empty = { products: [] as { slug: string; updatedAt: Date }[],
    pages: [] as { slug: string; updatedAt: Date }[],
    categories: [] as { slug: string; updatedAt: Date }[] };
  if (!isDbConfigured()) return empty;
  const [prods, pages, cats, prodCats] = await Promise.all([
    getDb().select({ slug: products.slug, updatedAt: products.updatedAt }).from(products)
      .where(eq(products.status, "published")).orderBy(desc(products.updatedAt)).limit(SITEMAP_LIMIT),
    getDb().select({ slug: cmsPages.slug, updatedAt: cmsPages.updatedAt }).from(cmsPages)
      .where(eq(cmsPages.status, "published")).orderBy(desc(cmsPages.updatedAt)).limit(1000),
    getDb().select({ id: categories.id, parentId: categories.parentId, slug: categories.slug, updatedAt: categories.updatedAt })
      .from(categories).orderBy(desc(categories.updatedAt)).limit(5000),
    getDb().select({ categoryId: products.categoryId }).from(products)
      .where(eq(products.status, "published")).limit(SITEMAP_LIMIT),
  ]);
  // Only categories that (via descendants) hold a published product:
  // empty category archives are thin duplicates of /shop for crawlers.
  const parentOf = new Map(cats.map((c) => [c.id, c.parentId]));
  const withProducts = new Set<string>();
  for (const row of prodCats) {
    let id: string | null = row.categoryId;
    const guard = new Set<string>();
    while (id && !guard.has(id)) { guard.add(id); withProducts.add(id); id = parentOf.get(id) ?? null; }
  }
  return {
    products: prods, pages,
    categories: cats.filter((c) => withProducts.has(c.id))
      .map((c) => ({ slug: c.slug, updatedAt: c.updatedAt })),
  };
}
export { or };
