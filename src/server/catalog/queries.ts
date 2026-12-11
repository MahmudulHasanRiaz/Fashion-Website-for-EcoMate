import { sql } from "drizzle-orm";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { getDb, isDbConfigured } from "@/server/db";
import type { ProductSummary } from "@/features/catalog/types";
import { escapeLikePattern } from "@/lib/validate";

export type SortMode = "default" | "popularity" | "best-selling" | "price-low" | "price-high" | "newest" | "featured";
export const SORT_MODES: { value: SortMode; label: string }[] = [
  { value: "default", label: "Default" },
  { value: "popularity", label: "Popularity" },
  { value: "best-selling", label: "Best selling" },
  { value: "price-low", label: "Price: low to high" },
  { value: "price-high", label: "Price: high to low" },
  { value: "newest", label: "Newest" },
  { value: "featured", label: "Featured" },
];
export interface ArchiveFilters {
  categorySlug?: string; brandSlugs?: string[]; tagSlugs?: string[];
  minPrice?: number; maxPrice?: number; q?: string; sort?: SortMode;
  page?: number; perPage?: number; onlySale?: boolean;
}
type Row = Record<string, unknown>;
async function rows(query: ReturnType<typeof sql>): Promise<Row[]> {
  const [result] = await getDb().execute(query);
  return result as unknown as Row[];
}
function toSummary(r: Row): ProductSummary {
  return {
    id: String(r.id), slug: String(r.slug), name: String(r.name), sku: String(r.sku),
    price: Number(r.price), compareAtPrice: r.compare_at_price === null ? null : Number(r.compare_at_price),
    image: r.image ? String(r.image) : "", category: r.category_name ? String(r.category_name) : "",
    inStock: Boolean(r.in_stock),
    defaultVariantId: r.default_variant_id ? String(r.default_variant_id) : null,
    variantCount: r.variant_count === undefined ? undefined : Number(r.variant_count),
    defaultVariantSize: r.default_variant_size ? String(r.default_variant_size) : null,
    defaultVariantColour: r.default_variant_colour ? String(r.default_variant_colour) : null,
    defaultVariantSku: r.default_variant_sku ? String(r.default_variant_sku) : null,
    defaultVariantPrice: r.default_variant_price === null || r.default_variant_price === undefined
      ? null : Number(r.default_variant_price),
  };
}
/** Invalid sort/page params fall back instead of 500ing (audit m5/D13). */
export const safePage = (v: number | undefined): number =>
  Number.isFinite(v) && (v as number) >= 1 ? Math.min(100000, Math.floor(v as number)) : 1;
export const safePerPage = (v: number | undefined, dflt = 24): number =>
  Number.isFinite(v) && (v as number) >= 1 ? Math.min(60, Math.floor(v as number)) : dflt;
/** Every sort ends in p.id so pagination/load-more is stable: equal
 *  price/date/count rows can never repeat or vanish between pages. */
const SORT_SQL: Record<SortMode, string> = {
  default: "p.is_featured DESC, p.created_at DESC, p.id DESC",
  popularity: "p.view_count DESC, p.sold_count DESC, p.id DESC",
  "best-selling": "p.sold_count DESC, p.created_at DESC, p.id DESC",
  "price-low": "p.price ASC, p.id ASC",
  "price-high": "p.price DESC, p.id DESC",
  newest: "p.created_at DESC, p.id DESC",
  featured: "p.is_featured DESC, p.sold_count DESC, p.id DESC",
};
const dedupeCap = (xs?: string[]): string[] =>
  [...new Set((xs ?? []).map((x) => x.trim()).filter(Boolean))].slice(0, 50);
/**
 * Category subtree ids resolved in JS, not a recursive CTE: MariaDB (common
 * on shared hosting) rejects the correlated recursive CTE this used before,
 * which 500'd the homepage/shop on a fresh Hostinger deploy while MySQL 8
 * dev tolerated it. Category counts are small; one flat query is fine.
 */
export function subtreeIds(
  cats: { id: string; parentId: string | null }[],
  rootId: string,
): string[] {
  const children = new Map<string, string[]>();
  for (const c of cats) {
    if (!c.parentId) continue;
    const list = children.get(c.parentId) ?? [];
    list.push(c.id);
    children.set(c.parentId, list);
  }
  const out: string[] = [];
  const stack = [rootId];
  const seen = new Set<string>();
  while (stack.length) {
    const id = stack.pop()!;
    if (seen.has(id)) continue; // cycle guard: bad parent data must not hang
    seen.add(id);
    out.push(id);
    stack.push(...(children.get(id) ?? []));
  }
  return out;
}
const allCategories = cache(async function allCategories(): Promise<{ id: string; parentId: string | null; slug: string; name: string; image: string | null }[]> {
  const r = await rows(sql`SELECT id, parent_id, slug, name, image FROM categories ORDER BY sort_order, name`);
  return r.map((x) => ({
    id: String(x.id),
    parentId: x.parent_id ? String(x.parent_id) : null,
    slug: String(x.slug),
    name: String(x.name),
    image: x.image ? String(x.image) : null,
  }));
});
export async function listProducts(f: ArchiveFilters): Promise<{ items: ProductSummary[]; total: number; page: number; pages: number }> {
  const page = safePage(f.page);
  const perPage = safePerPage(f.perPage);
  if (!isDbConfigured()) return { items: [], total: 0, page, pages: 1 };
  const conds = [sql`p.status = 'published'`];
  if (f.categorySlug) {
    // Category + all descendants (nested tree), resolved in JS (see above).
    const cats = await allCategories();
    const root = cats.find((c) => c.slug === f.categorySlug);
    if (!root) return { items: [], total: 0, page, pages: 1 };
    const ids = subtreeIds(cats, root.id);
    conds.push(sql`p.category_id IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)})`);
  }
  const brandSlugs = dedupeCap(f.brandSlugs);
  if (brandSlugs.length) conds.push(sql`b.slug IN (${sql.join(brandSlugs.map((s) => sql`${s}`), sql`, `)})`);
  const tagSlugs = dedupeCap(f.tagSlugs);
  if (tagSlugs.length) conds.push(sql`EXISTS (SELECT 1 FROM product_tags pt JOIN tags t ON t.id = pt.tag_id
    WHERE pt.product_id = p.id AND t.slug IN (${sql.join(tagSlugs.map((s) => sql`${s}`), sql`, `)}))`);
  if (f.minPrice !== undefined && Number.isFinite(f.minPrice)) conds.push(sql`p.price >= ${Math.max(0, Math.floor(f.minPrice))}`);
  if (f.maxPrice !== undefined && Number.isFinite(f.maxPrice)) conds.push(sql`p.price <= ${Math.max(0, Math.floor(f.maxPrice))}`);
  if (f.onlySale) conds.push(sql`p.compare_at_price IS NOT NULL AND p.compare_at_price > p.price`);
  if (f.q) {
    // LIKE wildcards in user text must match literally, not as patterns.
    const pat = `%${escapeLikePattern(f.q.trim().slice(0, 100))}%`;
    conds.push(sql`(p.name LIKE ${pat} OR p.sku LIKE ${pat})`);
  }
  const where = sql.join(conds, sql` AND `);
  const sort = SORT_SQL[f.sort ?? "default"] ?? SORT_SQL.default;
  const [countRow] = await rows(sql`SELECT COUNT(*) AS total FROM products p LEFT JOIN brands b ON b.id = p.brand_id WHERE ${where}`);
  const total = Number(countRow?.total ?? 0);
  const items = await rows(sql`
    SELECT p.id, p.slug, p.name, p.sku, p.price, p.compare_at_price, p.in_stock,
      c.name AS category_name,
      (SELECT m.url FROM media m WHERE m.product_id = p.id ORDER BY m.sort_order, m.id LIMIT 1) AS image
    FROM products p
    LEFT JOIN brands b ON b.id = p.brand_id
    LEFT JOIN categories c ON c.id = p.category_id
    WHERE ${where}
    ORDER BY ${sql.raw(sort)}
    LIMIT ${perPage} OFFSET ${(page - 1) * perPage}`);
  return { items: await enrichVariants(items.map(toSummary)), total, page, pages: Math.max(1, Math.ceil(total / perPage)) };
}

/** One batched variants query for a page of products (was 5 correlated
 *  subqueries per row). Default variant = cheapest in-stock, as before. */
async function enrichVariants(items: ProductSummary[]): Promise<ProductSummary[]> {
  if (!items.length) return items;
  const ids = items.map((i) => i.id);
  const vars = await rows(sql`SELECT id, product_id, sku, size, colour, price, stock_status
    FROM variants WHERE product_id IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)})
    ORDER BY price ASC, id ASC`);
  const byProduct = new Map<string, Row[]>();
  for (const v of vars) {
    const list = byProduct.get(String(v.product_id)) ?? [];
    list.push(v); byProduct.set(String(v.product_id), list);
  }
  for (const item of items) {
    const list = byProduct.get(item.id) ?? [];
    const dflt = list.find((v) => v.stock_status === "in_stock");
    item.variantCount = list.length;
    item.defaultVariantId = dflt ? String(dflt.id) : null;
    item.defaultVariantSize = dflt?.size ? String(dflt.size) : null;
    item.defaultVariantColour = dflt?.colour ? String(dflt.colour) : null;
    item.defaultVariantSku = dflt ? String(dflt.sku) : null;
    item.defaultVariantPrice = dflt ? Number(dflt.price) : null;
  }
  return items;
}

export interface Facet { slug: string; name: string; count: number; }
export type CategoryNode = Facet & { id: string; parentId: string | null; image: string | null };
const categoryTreeUncached = async (): Promise<CategoryNode[]> => {
  if (!isDbConfigured()) return [];
  const cats = await allCategories();
  if (cats.length === 0) return [];
  // Published-product count per category, rolled up over each subtree in JS.
  const [counts, productImages] = await Promise.all([
    rows(sql`
      SELECT category_id, COUNT(*) AS count FROM products
      WHERE status='published' AND category_id IS NOT NULL GROUP BY category_id`),
    // Representative image per category (best seller first) for tiles when
    // the category itself has no admin-set image.
    rows(sql`
      SELECT p.category_id AS category_id,
        (SELECT m.url FROM media m WHERE m.product_id = p.id ORDER BY m.sort_order LIMIT 1) AS image
      FROM products p
      WHERE p.status='published' AND p.category_id IS NOT NULL
      ORDER BY p.sold_count DESC, p.created_at DESC LIMIT 300`),
  ]);
  const direct = new Map(counts.map((x) => [String(x.category_id), Number(x.count)]));
  const repImage = new Map<string, string>();
  for (const r of productImages) {
    const catId = String(r.category_id);
    if (r.image && !repImage.has(catId)) repImage.set(catId, String(r.image));
  }
  return cats.map((c) => {
    const subtree = subtreeIds(cats, c.id);
    return {
      ...c,
      count: subtree.reduce((sum, id) => sum + (direct.get(id) ?? 0), 0),
      image: c.image ?? subtree.map((id) => repImage.get(id)).find(Boolean) ?? null,
    };
  });
};
/** Catalogue chrome (category tree/facets/price range) changes rarely and
 *  is not stock/price truth, so a 60s data cache is safe; product lists,
 *  PDP and checkout always read live. Admin writes revalidatePath("/",
 *  "layout") and the TTL bounds staleness regardless. */
export const categoryTree = unstable_cache(categoryTreeUncached, ["category-tree"], { revalidate: 60, tags: ["catalog"] });
async function categoryScopeIds(categorySlug?: string): Promise<string[] | null> {
  if (!categorySlug) return null;
  const cats = await allCategories();
  const root = cats.find((c) => c.slug === categorySlug);
  return root ? subtreeIds(cats, root.id) : [];
}
/** Brand facets, scoped to the category subtree when one is selected so the
 *  filter options reflect the archive the customer is actually browsing. */
const brandFacetsUncached = async (categorySlug?: string): Promise<Facet[]> => {
  if (!isDbConfigured()) return [];
  const scope = await categoryScopeIds(categorySlug);
  if (scope && scope.length === 0) return [];
  const scopeCond = scope
    ? sql` AND p.category_id IN (${sql.join(scope.map((i) => sql`${i}`), sql`, `)})`
    : sql``;
  const r = await rows(sql`SELECT b.slug, b.name, COUNT(p.id) AS count FROM brands b
    LEFT JOIN products p ON p.brand_id = b.id AND p.status='published'${scopeCond}
    GROUP BY b.id, b.slug, b.name ORDER BY b.name`);
  return r.map((x) => ({ slug: String(x.slug), name: String(x.name), count: Number(x.count) }))
    .filter((f) => !scope || f.count > 0);
};
export const brandFacets = unstable_cache(brandFacetsUncached, ["brand-facets"], { revalidate: 60, tags: ["catalog"] });
const tagFacetsUncached = async (categorySlug?: string): Promise<Facet[]> => {
  if (!isDbConfigured()) return [];
  const scope = await categoryScopeIds(categorySlug);
  if (scope && scope.length === 0) return [];
  const r = scope
    ? await rows(sql`SELECT t.slug, t.name, COUNT(DISTINCT p.id) AS count FROM tags t
        JOIN product_tags pt ON pt.tag_id = t.id
        JOIN products p ON p.id = pt.product_id AND p.status='published'
          AND p.category_id IN (${sql.join(scope.map((i) => sql`${i}`), sql`, `)})
        GROUP BY t.id, t.slug, t.name ORDER BY t.name`)
    : await rows(sql`SELECT t.slug, t.name, COUNT(pt.product_id) AS count FROM tags t
        LEFT JOIN product_tags pt ON pt.tag_id = t.id GROUP BY t.id, t.slug, t.name ORDER BY t.name`);
  return r.map((x) => ({ slug: String(x.slug), name: String(x.name), count: Number(x.count) }));
};
export const tagFacets = unstable_cache(tagFacetsUncached, ["tag-facets"], { revalidate: 60, tags: ["catalog"] });
export async function publishedProductCount(): Promise<number> {
  if (!isDbConfigured()) return 0;
  const [r] = await rows(sql`SELECT COUNT(*) AS total FROM products WHERE status='published'`);
  return Number(r?.total ?? 0);
}
const priceRangeUncached = async (): Promise<{ min: number; max: number }> => {
  if (!isDbConfigured()) return { min: 0, max: 0 };
  const [r] = await rows(sql`SELECT MIN(price) AS min, MAX(price) AS max FROM products WHERE status='published'`);
  return { min: Number(r?.min ?? 0), max: Number(r?.max ?? 0) };
};
export const priceRange = unstable_cache(priceRangeUncached, ["price-range"], { revalidate: 60, tags: ["catalog"] });
export type SearchSort = "relevance" | "price-low" | "price-high" | "newest" | "best-selling";
export const SEARCH_SORTS: { value: SearchSort; label: string }[] = [
  { value: "relevance", label: "Best match" },
  { value: "best-selling", label: "Best selling" },
  { value: "price-low", label: "Price: low to high" },
  { value: "price-high", label: "Price: high to low" },
  { value: "newest", label: "Newest" },
];
const SEARCH_ORDER: Record<SearchSort, string> = {
  relevance: "exact_sku DESC, score DESC, p.id DESC",
  "best-selling": "exact_sku DESC, p.sold_count DESC, p.id DESC",
  "price-low": "exact_sku DESC, p.price ASC, p.id ASC",
  "price-high": "exact_sku DESC, p.price DESC, p.id DESC",
  newest: "exact_sku DESC, p.created_at DESC, p.id DESC",
};
/** Normalise a shopper query into search terms: punctuation stripped,
 *  duplicates dropped, capped so a pasted paragraph cannot build a huge
 *  boolean query. Pure — unit-tested. */
export function searchTerms(q: string): string[] {
  const seen = new Set<string>();
  for (const raw of q.trim().toLowerCase().split(/\s+/)) {
    const term = raw.replace(/[^\p{L}\p{N}]/gu, "").slice(0, 40);
    if (term && !seen.has(term)) seen.add(term);
    if (seen.size >= 6) break;
  }
  return [...seen];
}
/** Boolean-mode FULLTEXT query. "all" requires every term (precise);
 *  "any" matches at least one (forgiving fallback for natural queries
 *  like "red eid dress for girls" that would otherwise zero-result). */
export function booleanQueryFor(terms: string[], mode: "all" | "any"): string {
  return terms.map((t) => `${mode === "all" ? "+" : ""}${t}*`).join(" ");
}
const escapeLike = escapeLikePattern;

/**
 * Forgiving search, honest total + pagination; exact SKU always first.
 * Pass 1: FULLTEXT requiring every term. If that finds nothing (or the
 * terms are too short for the FULLTEXT minimum token size), pass 2
 * relaxes to any-term FULLTEXT, then to a LIKE scan over name/SKU so
 * 1–2 character and partial-word queries still answer.
 */
export async function searchProductsPaged(
  q: string, opts: { page?: number; perPage?: number; sort?: SearchSort } = {},
): Promise<{ items: ProductSummary[]; total: number; page: number; pages: number }> {
  const page = safePage(opts.page);
  const perPage = safePerPage(opts.perPage);
  const empty = { items: [], total: 0, page, pages: 1 };
  if (!isDbConfigured() || !q.trim()) return empty;
  const terms = searchTerms(q);
  if (terms.length === 0) return empty;
  const run = async (match: ReturnType<typeof sql>, score: ReturnType<typeof sql>) => {
    const [countRow] = await rows(sql`SELECT COUNT(*) AS total FROM products p WHERE p.status='published' AND ${match}`);
    const total = Number(countRow?.total ?? 0);
    if (total === 0) return null;
    const order = SEARCH_ORDER[opts.sort ?? "relevance"] ?? SEARCH_ORDER.relevance;
    const r = await rows(sql`
      SELECT p.id, p.slug, p.name, p.sku, p.price, p.compare_at_price, p.in_stock, c.name AS category_name,
        (SELECT m.url FROM media m WHERE m.product_id = p.id ORDER BY m.sort_order, m.id LIMIT 1) AS image,
        (p.sku = ${q.trim()}) AS exact_sku, ${score} AS score
      FROM products p LEFT JOIN categories c ON c.id = p.category_id
      WHERE p.status='published' AND ${match}
      ORDER BY ${sql.raw(order)} LIMIT ${perPage} OFFSET ${(page - 1) * perPage}`);
    return { items: await enrichVariants(r.map(toSummary)), total, page, pages: Math.max(1, Math.ceil(total / perPage)) };
  };
  const fulltext = (mode: "all" | "any") => {
    const bq = booleanQueryFor(terms, mode);
    return run(
      sql`(p.sku = ${q.trim()} OR MATCH(p.name, p.sku, p.search_text) AGAINST (${bq} IN BOOLEAN MODE))`,
      sql`MATCH(p.name, p.sku, p.search_text) AGAINST (${bq} IN BOOLEAN MODE)`,
    );
  };
  // Terms under 3 chars are below InnoDB's default FULLTEXT token size:
  // skip straight to LIKE so "xl" / "s" still find products.
  if (terms.every((t) => t.length >= 3)) {
    const precise = await fulltext("all");
    if (precise) return precise;
    if (terms.length > 1) {
      const relaxed = await fulltext("any");
      if (relaxed) return relaxed;
    }
  }
  const likeConds = terms.map((t) => {
    const pat = `%${escapeLike(t)}%`;
    return sql`(p.name LIKE ${pat} OR p.sku LIKE ${pat})`;
  });
  const liked = await run(
    sql`(p.sku = ${q.trim()} OR ${sql.join(likeConds, sql` OR `)})`,
    sql`0`,
  );
  return liked ?? empty;
}
export async function searchProducts(q: string, limit = 24): Promise<ProductSummary[]> {
  return (await searchProductsPaged(q, { perPage: limit })).items;
}
/** Popular search suggestions from real catalogue data (tags + categories
 *  that actually have products) — never invented terms. */
export async function popularSearches(limit = 8): Promise<string[]> {
  if (!isDbConfigured()) return [];
  try {
    const [tags, cats] = await Promise.all([tagFacets(), categoryTree()]);
    const terms = [
      ...tags.filter((t) => t.count > 0).sort((a, b) => b.count - a.count).map((t) => t.name),
      ...cats.filter((c) => !c.parentId && c.count > 0).map((c) => c.name),
    ];
    const seen = new Set<string>();
    return terms.map((t) => t.trim()).filter((t) => {
      const k = t.toLowerCase();
      if (!t || t.length > 40 || seen.has(k)) return false;
      seen.add(k); return true;
    }).slice(0, limit);
  } catch { return []; }
}
export interface CategorySuggestion { slug: string; name: string; count: number }
export interface ProductSuggestion {
  slug: string; name: string; image: string; price: number;
  compareAtPrice: number | null; category: string;
}
export interface SearchSuggestions {
  products: ProductSuggestion[]; categories: CategorySuggestion[]; popular: string[];
}
/** Rank categories for a query: exact/prefix beats word-prefix beats
 *  substring; empty categories never suggested. Pure — unit-tested. */
export function rankCategoryMatches(
  cats: CategorySuggestion[], q: string, limit = 4,
): CategorySuggestion[] {
  const needle = q.trim().toLowerCase();
  if (!needle) return [];
  const score = (name: string): number => {
    const n = name.toLowerCase();
    if (n === needle) return 0;
    if (n.startsWith(needle)) return 1;
    if (n.split(/\s+/).some((w) => w.startsWith(needle))) return 2;
    if (n.includes(needle)) return 3;
    return -1;
  };
  return cats
    .filter((c) => c.count > 0)
    .map((c) => ({ c, s: score(c.name) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => a.s - b.s || b.c.count - a.c.count || a.c.name.localeCompare(b.c.name))
    .slice(0, limit)
    .map((x) => x.c);
}
/** Live suggestions for the header search overlay/dropdown. Empty query
 *  returns popular terms only; a query returns matching products (thumb +
 *  price) and categories. Never throws — search chrome must not break. */
export async function searchSuggestions(q: string): Promise<SearchSuggestions> {
  const query = q.trim().slice(0, 80);
  try {
    if (!query) return { products: [], categories: [], popular: await popularSearches(8) };
    const [result, cats] = await Promise.all([
      searchProductsPaged(query, { perPage: 6 }),
      categoryTree().catch(() => [] as CategoryNode[]),
    ]);
    return {
      products: result.items.map((p) => ({
        slug: p.slug, name: p.name, image: p.image, price: p.price,
        compareAtPrice: p.compareAtPrice ?? null, category: p.category,
      })),
      categories: rankCategoryMatches(cats, query),
      popular: [],
    };
  } catch {
    return { products: [], categories: [], popular: [] };
  }
}
export interface ProductDetail extends ProductSummary {
  description: string | null; shortDescription: string | null;
  seoTitle: string | null; seoDescription: string | null; updatedAt: string | null;
  brand: string | null; categorySlug: string | null;
  images: string[]; tags: string[];
  /** Same images with colour/variant links for the smart PDP gallery. */
  imageMeta: { id: string; url: string; alt: string | null; colour: string | null; variantId: string | null }[];
  variants: { id: string; externalId: string | null; sku: string; size: string | null; colour: string | null; price: number; compareAtPrice: number | null; stockQty: number; stockStatus: string }[];
}
export const getProduct = cache(async (slug: string): Promise<ProductDetail | null> => {
  if (!isDbConfigured()) return null;
  const [p] = await rows(sql`SELECT p.*, c.name AS category_name, c.slug AS category_slug, b.name AS brand_name
    FROM products p LEFT JOIN categories c ON c.id=p.category_id LEFT JOIN brands b ON b.id=p.brand_id
    WHERE p.slug = ${slug} AND p.status='published' LIMIT 1`);
  if (!p) return null;
  const [imgs, vars, tgs] = await Promise.all([
    rows(sql`SELECT id, url, alt, colour, variant_id FROM media WHERE product_id = ${String(p.id)} ORDER BY sort_order`),
    rows(sql`SELECT * FROM variants WHERE product_id = ${String(p.id)} ORDER BY size, colour`),
    rows(sql`SELECT t.name FROM product_tags pt JOIN tags t ON t.id=pt.tag_id WHERE pt.product_id = ${String(p.id)}`),
  ]);
  return {
    ...toSummary({ ...p, image: imgs[0]?.url ?? "" }),
    description: p.description ? String(p.description) : null,
    shortDescription: p.short_description ? String(p.short_description) : null,
    seoTitle: p.seo_title ? String(p.seo_title) : null,
    seoDescription: p.seo_description ? String(p.seo_description) : null,
    updatedAt: p.updated_at ? new Date(p.updated_at as string).toISOString() : null,
    brand: p.brand_name ? String(p.brand_name) : null,
    categorySlug: p.category_slug ? String(p.category_slug) : null,
    images: imgs.map((i) => String(i.url)),
    imageMeta: imgs.map((i) => ({
      id: String(i.id), url: String(i.url), alt: i.alt ? String(i.alt) : null,
      colour: i.colour ? String(i.colour) : null,
      variantId: i.variant_id ? String(i.variant_id) : null,
    })),
    tags: tgs.map((t) => String(t.name)),
    variants: vars.map((v) => ({
      id: String(v.id), externalId: v.external_id ? String(v.external_id) : null,
      sku: String(v.sku), size: v.size ? String(v.size) : null,
      colour: v.colour ? String(v.colour) : null, price: Number(v.price),
      compareAtPrice: v.compare_at_price === null ? null : Number(v.compare_at_price),
      stockQty: Number(v.stock_qty), stockStatus: String(v.stock_status),
    })),
  };
});
/** Fire-and-forget PDP view count, called once by the page (not metadata):
 *  must never slow or lock the PDP request. */
export function recordProductView(productId: string): void {
  if (!isDbConfigured()) return;
  void getDb().execute(sql`UPDATE products SET view_count = view_count + 1 WHERE id = ${productId}`).catch(() => {});
}
export async function relatedProducts(productId: string, categorySlug: string | null, limit = 8): Promise<ProductSummary[]> {
  if (!categorySlug) return [];
  const { items } = await listProducts({ categorySlug, perPage: limit + 1, sort: "best-selling" });
  return items.filter((i) => i.id !== productId).slice(0, limit);
}
