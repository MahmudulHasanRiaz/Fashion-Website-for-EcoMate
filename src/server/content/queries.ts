import { and, asc, desc, eq, or } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/server/db";
import { categories, cmsPages, contentBlocks, products, reviews, sizeCharts } from "@/server/db/schema";

export async function activeBlocks(type: string) {
  if (!isDbConfigured()) return [];
  try {
    return await getDb().select().from(contentBlocks)
      .where(and(eq(contentBlocks.type, type), eq(contentBlocks.active, true)))
      .orderBy(asc(contentBlocks.sortOrder));
  } catch { return []; }
}
export async function publishedPages() {
  if (!isDbConfigured()) return [];
  try { return await getDb().select().from(cmsPages).where(eq(cmsPages.status, "published")).orderBy(asc(cmsPages.title)); }
  catch { return []; }
}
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
export async function sitemapData() {
  if (!isDbConfigured()) return { products: [] as { slug: string; updatedAt: Date }[], pages: [] as { slug: string; updatedAt: Date }[] };
  const [prods, pages] = await Promise.all([
    getDb().select({ slug: products.slug, updatedAt: products.updatedAt }).from(products).where(eq(products.status, "published")),
    getDb().select({ slug: cmsPages.slug, updatedAt: cmsPages.updatedAt }).from(cmsPages).where(eq(cmsPages.status, "published")),
  ]);
  return { products: prods, pages };
}
export { or };
