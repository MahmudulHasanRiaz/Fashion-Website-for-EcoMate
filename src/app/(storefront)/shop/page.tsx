import Link from "next/link";
import type { Metadata } from "next";
import { sql } from "drizzle-orm";
import { LayoutGrid, List, X } from "lucide-react";
import { ArchiveFilters } from "@/components/storefront/ArchiveFilters";
import { AutoSubmitSelect, ChipScroller, ShopFilters } from "@/components/storefront/ShopFilters";
import {
  breadcrumbCls, breadcrumbLinkCls, chipCls, containerWide,
  filterChipCls,
} from "@/components/storefront/recipes";
import { ProductCard } from "@/components/storefront/ProductCard";
import {
  brandFacets, categoryTree, priceRange, publishedProductCount, SORT_MODES,
  subtreeIds, tagFacets, type SortMode,
} from "@/server/catalog/queries";
import { getDb, isDbConfigured } from "@/server/db";
import { buttonClasses } from "@/components/ui/classes";
import { EmptyState } from "@/components/ui/empty-state";
import {
  activeFilterChips, clearAllHref, effectivePriceRange, loadMoreState, loadedPages,
  shapeVariantFacets, sortLabel, LOAD_MORE_PER_PAGE, type VariantFacet,
} from "@/features/shop/filter-params";
import { sortSizes } from "@/features/catalog/size-order";
import type { ProductSummary } from "@/features/catalog/types";
import { formatMoney } from "@/lib/money";
import { loadStoreConfig } from "@/server/settings/load";

export const dynamic = "force-dynamic";
type SP = Record<string, string | string[] | undefined>;
const arr = (v: string | string[] | undefined) =>
  [...new Set((Array.isArray(v) ? v : v ? [v] : []).map((x) => x.trim()).filter(Boolean))];

/**
 * Archive query local to this page (queries.ts is owned elsewhere): same
 * conditions as listProducts PLUS size/colour/in-stock variant filtering
 * and card enrichment (brand, rating, in-stock sizes, variant price span).
 * Size/colour match an IN-STOCK variant — showing a product for "Size M"
 * when M is sold out is a dead end; facet counts use the same rule.
 */
const SORT_SQL: Record<SortMode, string> = {
  default: "p.is_featured DESC, p.created_at DESC, p.id DESC",
  popularity: "p.view_count DESC, p.sold_count DESC, p.id DESC",
  "best-selling": "p.sold_count DESC, p.created_at DESC, p.id DESC",
  "price-low": "p.price ASC, p.id ASC",
  "price-high": "p.price DESC, p.id DESC",
  newest: "p.created_at DESC, p.id DESC",
  featured: "p.is_featured DESC, p.sold_count DESC, p.id DESC",
};
type Row = Record<string, unknown>;
async function rows(query: ReturnType<typeof sql>): Promise<Row[]> {
  const [result] = await getDb().execute(query);
  return result as unknown as Row[];
}
const inList = (values: string[]) => sql.join(values.map((v) => sql`${v}`), sql`, `);

interface ArchiveArgs {
  categoryIds: string[] | null; brandSlugs: string[]; tagSlugs: string[];
  sizes: string[]; colours: string[]; inStockOnly: boolean;
  minPrice?: number; maxPrice?: number; q?: string; sort: SortMode;
  onlySale: boolean; limit: number;
}
async function listArchive(a: ArchiveArgs): Promise<{ items: ProductSummary[]; total: number }> {
  if (!isDbConfigured()) return { items: [], total: 0 };
  const conds = [sql`p.status = 'published'`];
  if (a.categoryIds) conds.push(sql`p.category_id IN (${inList(a.categoryIds)})`);
  if (a.brandSlugs.length) conds.push(sql`b.slug IN (${inList(a.brandSlugs)})`);
  if (a.tagSlugs.length) conds.push(sql`EXISTS (SELECT 1 FROM product_tags pt JOIN tags t ON t.id = pt.tag_id
    WHERE pt.product_id = p.id AND t.slug IN (${inList(a.tagSlugs)}))`);
  if (a.sizes.length || a.colours.length) {
    const vConds = [sql`v.product_id = p.id`, sql`v.stock_status = 'in_stock'`];
    if (a.sizes.length) vConds.push(sql`v.size IN (${inList(a.sizes)})`);
    if (a.colours.length) vConds.push(sql`v.colour IN (${inList(a.colours)})`);
    conds.push(sql`EXISTS (SELECT 1 FROM variants v WHERE ${sql.join(vConds, sql` AND `)})`);
  } else if (a.inStockOnly) {
    conds.push(sql`p.in_stock = 1`);
  }
  if (a.minPrice !== undefined) conds.push(sql`p.price >= ${Math.max(0, Math.floor(a.minPrice))}`);
  if (a.maxPrice !== undefined) conds.push(sql`p.price <= ${Math.max(0, Math.floor(a.maxPrice))}`);
  if (a.onlySale) conds.push(sql`p.compare_at_price IS NOT NULL AND p.compare_at_price > p.price`);
  if (a.q) {
    const like = `%${a.q.replace(/[%_\\]/g, "\\$&")}%`;
    conds.push(sql`(p.name LIKE ${like} OR p.sku LIKE ${like})`);
  }
  const where = sql.join(conds, sql` AND `);
  const [countRow] = await rows(sql`SELECT COUNT(*) AS total FROM products p LEFT JOIN brands b ON b.id = p.brand_id WHERE ${where}`);
  const total = Number(countRow?.total ?? 0);
  if (total === 0) return { items: [], total };
  const found = await rows(sql`
    SELECT p.id, p.slug, p.name, p.sku, p.price, p.compare_at_price, p.in_stock,
      c.name AS category_name, b.name AS brand_name,
      (SELECT m.url FROM media m WHERE m.product_id = p.id ORDER BY m.sort_order, m.id LIMIT 1) AS image
    FROM products p
    LEFT JOIN brands b ON b.id = p.brand_id
    LEFT JOIN categories c ON c.id = p.category_id
    WHERE ${where}
    ORDER BY ${sql.raw(SORT_SQL[a.sort])}
    LIMIT ${a.limit}`);
  const items: ProductSummary[] = found.map((r) => ({
    id: String(r.id), slug: String(r.slug), name: String(r.name), sku: String(r.sku),
    price: Number(r.price),
    compareAtPrice: r.compare_at_price === null ? null : Number(r.compare_at_price),
    image: r.image ? String(r.image) : "",
    category: r.category_name ? String(r.category_name) : "",
    brand: r.brand_name ? String(r.brand_name) : null,
    inStock: Boolean(r.in_stock),
  }));
  await enrichCards(items);
  return { items, total };
}

/** One variants query + one reviews query for the whole page of cards. */
async function enrichCards(items: ProductSummary[]): Promise<void> {
  if (!items.length) return;
  const ids = items.map((i) => i.id);
  const [vars, ratings] = await Promise.all([
    rows(sql`SELECT id, product_id, sku, size, colour, price, stock_status
      FROM variants WHERE product_id IN (${inList(ids)}) ORDER BY price ASC, id ASC`),
    rows(sql`SELECT product_id, AVG(rating) AS avg_rating, COUNT(*) AS n
      FROM reviews WHERE product_id IN (${inList(ids)}) AND status = 'approved'
      GROUP BY product_id`),
  ]);
  const byProduct = new Map<string, Row[]>();
  for (const v of vars) {
    const list = byProduct.get(String(v.product_id)) ?? [];
    list.push(v); byProduct.set(String(v.product_id), list);
  }
  const ratingBy = new Map(ratings.map((r) => [String(r.product_id), r]));
  for (const item of items) {
    const list = byProduct.get(item.id) ?? [];
    const inStock = list.filter((v) => v.stock_status === "in_stock");
    const dflt = inStock[0];
    item.variantCount = list.length;
    item.defaultVariantId = dflt ? String(dflt.id) : null;
    item.defaultVariantSize = dflt?.size ? String(dflt.size) : null;
    item.defaultVariantColour = dflt?.colour ? String(dflt.colour) : null;
    item.defaultVariantSku = dflt ? String(dflt.sku) : null;
    item.defaultVariantPrice = dflt ? Number(dflt.price) : null;
    item.sizes = sortSizes([...new Set(inStock.map((v) => String(v.size ?? "").trim()).filter(Boolean))]);
    const prices = list.map((v) => Number(v.price)).filter((n) => Number.isFinite(n));
    item.priceMin = prices.length ? Math.min(...prices) : null;
    item.priceMax = prices.length ? Math.max(...prices) : null;
    const rating = ratingBy.get(item.id);
    if (rating && Number(rating.n) > 0) {
      item.rating = Number(rating.avg_rating);
      item.ratingCount = Number(rating.n);
    }
  }
}

/** Size/colour facet counts: distinct published products (in category
 *  scope) with an in-stock variant of that value — same rule as filtering,
 *  so a count never promises products the filter then hides. */
async function variantFacets(categoryIds: string[] | null): Promise<{ sizes: VariantFacet[]; colours: VariantFacet[] }> {
  if (!isDbConfigured()) return { sizes: [], colours: [] };
  const scope = categoryIds ? sql` AND p.category_id IN (${inList(categoryIds)})` : sql``;
  const facet = async (column: "size" | "colour") => {
    const imageCol = column === "colour"
      ? sql`, (SELECT m.url FROM media m WHERE LOWER(m.colour) = LOWER(v.colour) ORDER BY m.sort_order LIMIT 1) AS image`
      : sql``;
    const r = await rows(sql`SELECT v.${sql.raw(column)} AS value, COUNT(DISTINCT p.id) AS count${imageCol}
      FROM variants v
      JOIN products p ON p.id = v.product_id AND p.status = 'published'${scope}
      WHERE v.stock_status = 'in_stock' AND v.${sql.raw(column)} IS NOT NULL AND TRIM(v.${sql.raw(column)}) <> ''
      GROUP BY v.${sql.raw(column)}`);
    return shapeVariantFacets(
      r.map((x) => ({ value: x.value ? String(x.value) : null, count: Number(x.count), image: x.image ? String(x.image) : null })), column);
  };
  const [sizes, colours] = await Promise.all([facet("size"), facet("colour")]);
  return { sizes, colours };
}

export async function generateMetadata({ searchParams }: { searchParams: Promise<SP> }): Promise<Metadata> {
  const sp = await searchParams;
  const cod = (await loadStoreConfig().catch(() => null))?.codEnabled;
  const codSuffix = cod ? " Cash on delivery available." : "";
  if (sp.sale === "1") return {
    title: "Sale", description: `Discounted fashion.${codSuffix}`,
    alternates: { canonical: "/shop?sale=1" },
    openGraph: { title: "Sale", url: "/shop?sale=1", type: "website" },
  };
  const slug = typeof sp.category === "string" ? sp.category : "";
  if (slug) {
    const categories = await categoryTree().catch(() => []);
    const cat = categories.find((c) => c.slug === slug);
    if (cat) return {
      title: cat.name,
      description: `Shop ${cat.name}.${codSuffix}`,
      alternates: { canonical: `/shop?category=${encodeURIComponent(slug)}` },
      openGraph: { title: cat.name, url: `/shop?category=${encodeURIComponent(slug)}`, type: "website" },
    };
  }
  return {
    title: "Shop", description: `Shop the full collection.${codSuffix}`,
    alternates: { canonical: "/shop" },
    openGraph: { title: "Shop", url: "/shop", type: "website" },
  };
}

export default async function ShopPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const view = sp.view === "list" ? "list" : "grid";
  const sort = (SORT_MODES.some((s) => s.value === sp.sort) ? sp.sort : "default") as SortMode;
  const categorySlug = typeof sp.category === "string" && sp.category ? sp.category : undefined;
  const price = effectivePriceRange(sp);
  const pagesLoaded = loadedPages(sp.page);
  const categories = await categoryTree();
  const activeCategory = categorySlug ? categories.find((c) => c.slug === categorySlug) : undefined;
  // Honest state for a stale/typed category slug instead of a silent empty grid.
  const invalidCategory = Boolean(categorySlug) && !activeCategory;
  const parentCategory = activeCategory?.parentId
    ? categories.find((c) => c.id === activeCategory.parentId) : undefined;
  const categoryIds = activeCategory ? subtreeIds(categories, activeCategory.id) : null;

  const [result, brands, tags, facets, priceBounds, publishedTotal, config] = await Promise.all([
    invalidCategory
      ? Promise.resolve({ items: [] as ProductSummary[], total: 0 })
      : listArchive({
          categoryIds,
          brandSlugs: arr(sp.brand), tagSlugs: arr(sp.tag),
          sizes: arr(sp.size), colours: arr(sp.colour),
          inStockOnly: sp.stock === "1",
          minPrice: price.min, maxPrice: price.max,
          q: typeof sp.q === "string" && sp.q.trim() ? sp.q.trim() : undefined,
          sort, onlySale: sp.sale === "1",
          limit: pagesLoaded * LOAD_MORE_PER_PAGE,
        }),
    brandFacets(categorySlug), tagFacets(categorySlug), variantFacets(categoryIds),
    priceRange(), publishedProductCount(), loadStoreConfig(),
  ]);

  const hrefWith = (patch: Record<string, string | null>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) {
      if (k in patch) continue;
      if (Array.isArray(v)) [...new Set(v)].forEach((x) => params.append(k, x));
      else if (v) params.set(k, v);
    }
    for (const [k, v] of Object.entries(patch)) if (v) params.set(k, v);
    const qs = params.toString();
    return qs ? `/shop?${qs}` : "/shop";
  };
  const heading = invalidCategory ? "Category not found"
    : sp.sale === "1" ? "Sale" : activeCategory ? activeCategory.name : "Shop";
  const storeEmpty = publishedTotal === 0;
  const clearHref = clearAllHref(sp);
  // Category/Sale chips duplicate the H1 — chips show narrowing filters only.
  const chips = activeFilterChips(sp, {
    categories: new Map(categories.map((c) => [c.slug, c.name])),
    brands: new Map(brands.map((b) => [b.slug, b.name])),
    tags: new Map(tags.map((t) => [t.slug, t.name])),
  }, (poisha) => formatMoney(poisha, config.currency.symbol))
    .filter((c) => !c.key.startsWith("category:") && c.key !== "sale");
  const hiddenInputs = (exclude: string[]) => Object.entries(sp)
    .filter(([k, v]) => v && !exclude.includes(k))
    .flatMap(([k, v]) => [...new Set(Array.isArray(v) ? v : [v!])].map((x, i) => (
      <input key={`${k}-${i}`} type="hidden" name={k} value={x} />
    )));
  // Archive chips keep a 40px tap target at every width.
  const compactChip = "!min-h-10 !px-3 !text-[13px] sm:!px-3.5 sm:!text-sm";
  const viewBtn = (active: boolean) =>
    `grid h-10 w-10 place-items-center rounded-[5px] focus-visible:outline-2 focus-visible:outline-ring ${active ? "bg-brand text-brand-foreground" : "hover:bg-surface-hover"}`;
  // Category chips: roots on /shop; children (or siblings) inside a category.
  const chipCategories = invalidCategory
    ? categories.filter((c) => !c.parentId && c.count > 0)
    : activeCategory
      ? (categories.some((c) => c.parentId === activeCategory.id)
          ? categories.filter((c) => c.parentId === activeCategory.id)
          : parentCategory
            ? categories.filter((c) => c.parentId === parentCategory.id)
            : [])
      : categories.filter((c) => !c.parentId && c.count > 0);
  const { showing, hasMore, nextPage } = loadMoreState(result.total, pagesLoaded);

  return (
    <div className={`${containerWide} py-3 sm:py-6`}>
      {/* One header line (Boss 2026-12-11): breadcrumb left, page name
          opposite on the same line — no big repeated title below.
          Count sits polished beside the name; long names wrap on the
          right while the trail truncates, never overlapping. */}
      <div className="flex min-w-0 items-baseline justify-between gap-3">
        <nav aria-label="Breadcrumb" className={`${breadcrumbCls} min-w-0 shrink`}>
          <Link href="/" className={breadcrumbLinkCls}>Home</Link>
          {activeCategory ? (
            <>
              <span aria-hidden className="mx-1">/</span>
              <Link href="/shop" className={breadcrumbLinkCls}>Shop</Link>
              {parentCategory && (
                <>
                  <span aria-hidden className="mx-1">/</span>
                  <Link href={`/shop?category=${parentCategory.slug}`} className={`${breadcrumbLinkCls} min-w-0 truncate`}>{parentCategory.name}</Link>
                </>
              )}
            </>
          ) : null}
        </nav>
        <div className="flex min-w-0 items-baseline gap-2 text-right">
          <h1 aria-current="page" className="min-w-0 break-words text-base font-bold leading-tight tracking-tight sm:text-xl">{heading}</h1>
          {!invalidCategory && (
            <p className="shrink-0 text-[13px] tabular-nums text-muted-foreground sm:text-sm" role="status">
              {storeEmpty ? "No products yet" : `${result.total} ${result.total === 1 ? "product" : "products"}`}
              {price.adjusted ? " · price adjusted" : ""}
            </p>
          )}
        </div>
      </div>
      {chipCategories.length > 0 && (
        <ChipScroller label="Categories"
          className="-mx-4 mt-2.5 px-4 sm:-mx-6 sm:mt-3 sm:px-6 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0">
          {!activeCategory && !invalidCategory ? (
            <Link href={hrefWith({ category: null, page: null })} aria-current="page" className={chipCls(true, compactChip)}>All</Link>
          ) : parentCategory && activeCategory?.parentId ? (
            <Link href={hrefWith({ category: parentCategory.slug, page: null })} className={chipCls(false, compactChip)}>
              All {parentCategory.name}
            </Link>
          ) : activeCategory ? (
            <Link href={hrefWith({ category: null, page: null })} className={chipCls(false, compactChip)}>
              All categories</Link>
          ) : null}
          {chipCategories.map((c) => (
            <Link key={c.id} href={hrefWith({ category: c.slug, page: null })}
              aria-current={activeCategory?.slug === c.slug ? "page" : undefined}
              className={chipCls(activeCategory?.slug === c.slug, compactChip)}>
              {c.name}
              <span className={`tabular-nums ${activeCategory?.slug === c.slug ? "opacity-80" : "text-muted-foreground"}`}>{c.count}</span>
            </Link>
          ))}
        </ChipScroller>
      )}

      {invalidCategory ? (
        <div className="mt-8">
          <EmptyState title="This category does not exist"
            body="The link may be old, or the category was renamed. Pick a category above or browse the full shop."
            actionHref="/shop" actionLabel="Browse the shop" />
        </div>
      ) : storeEmpty ? (
        <div className="mt-8">
          <EmptyState title={config.content.emptyShopTitle}
            body={config.content.emptyShopBody || undefined}
            actionHref="/contact" actionLabel="Contact us" />
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-3 sm:mt-4 sm:gap-y-4 lg:grid-cols-[240px_minmax(0,1fr)] 2xl:grid-cols-[260px_minmax(0,1fr)]">
          {/* Filter panel renders once: drawer below lg, sticky sidebar
              above; toolbar (Filters + sort) sticks under header. The
              grid/list toggle is desktop-only — it wasted mobile width. */}
          <ShopFilters activeCount={chips.length} toolbar={(
            <>
              <form method="get" action="/shop" className="flex min-w-0 flex-1 items-center gap-2">
                {hiddenInputs(["sort", "page"])}
                <label htmlFor="shop-sort" className="sr-only">Sort products</label>
                {/* key: uncontrolled select must reset when sort changes via nav */}
                <AutoSubmitSelect key={sort} id="shop-sort" name="sort" defaultValue={sort}>
                  {SORT_MODES.map((s) => <option key={s.value} value={s.value}>{sortLabel(s.value, s.label)}</option>)}
                </AutoSubmitSelect>
                <noscript><button className={buttonClasses("outline", "!h-10 !min-h-10 shrink-0 rounded-md !text-[13px] sm:!text-sm")}>Sort</button></noscript>
              </form>
              <div className="ml-auto hidden shrink-0 items-center gap-0.5 rounded-md bg-surface p-0.5 sm:flex" role="group" aria-label="View">
                <Link href={hrefWith({ view: null, page: null })} aria-label="Grid view" aria-current={view === "grid" ? "true" : undefined} className={viewBtn(view === "grid")}>
                  <LayoutGrid size={16} aria-hidden />
                </Link>
                <Link href={hrefWith({ view: "list", page: null })} aria-label="List view" aria-current={view === "list" ? "true" : undefined} className={viewBtn(view === "list")}>
                  <List size={16} aria-hidden />
                </Link>
              </div>
            </>
          )}>
            <ArchiveFilters categories={categories} brands={brands} tags={tags} price={priceBounds}
              sizes={facets.sizes} colours={facets.colours} current={sp}
              currencySymbol={config.currency.symbol} clearHref={clearHref} />
          </ShopFilters>
          <section className="min-w-0 lg:col-start-2 lg:row-start-2">
            {chips.length > 0 && (
              <div className="mb-3 flex flex-wrap items-center gap-1.5 sm:mb-4 sm:gap-2" aria-label="Active filters">
                <span className="text-[13px] font-semibold tabular-nums sm:text-sm">{chips.length} active {chips.length === 1 ? "filter" : "filters"}:</span>
                {chips.map((chip) => (
                  <Link key={chip.key} href={chip.href} aria-label={`Remove filter ${chip.label}`}
                    className={`${filterChipCls} ${compactChip}`}>
                    {chip.label} <X size={14} aria-hidden />
                  </Link>
                ))}
                <Link href={clearHref} className="inline-flex min-h-10 items-center px-1.5 text-[13px] font-semibold underline sm:px-2 sm:text-sm">
                  Clear all{activeCategory ? ` in ${activeCategory.name}` : ""}
                </Link>
              </div>
            )}
            {result.items.length === 0 ? (
              <EmptyState title="No products match"
                body={activeCategory
                  ? `No products in ${activeCategory.name} match your filters. Try removing a filter — size and colour only match items currently in stock.`
                  : "No products match your filters. Try removing a filter — size and colour only match items currently in stock."}
                actionHref={chips.length ? clearHref : undefined}
                actionLabel={chips.length ? "Clear filters" : undefined} />
            ) : view === "grid" ? (
              <div className="-mx-2.5 grid min-w-0 grid-cols-2 gap-x-1.5 gap-y-3 sm:mx-0 sm:grid-cols-3 sm:gap-x-4 sm:gap-y-7 xl:grid-cols-4 2xl:grid-cols-5">
                {result.items.map((p) => <ProductCard key={p.id} product={p} />)}
              </div>
            ) : (
              // True list: one full-width row per product at every breakpoint.
              <div className="grid max-w-3xl">
                {result.items.map((p) => <ProductCard key={p.id} product={p} layout="list" />)}
              </div>
            )}
            {result.total > 0 && (
              <div className="mt-8 flex flex-col items-center gap-2">
                <p className="text-sm tabular-nums text-muted-foreground" role="status">
                  Showing {showing} of {result.total} {result.total === 1 ? "product" : "products"}
                </p>
                {hasMore && (
                  <Link href={hrefWith({ page: String(nextPage) })} scroll={false}
                    className={buttonClasses("outline", "w-full max-w-sm rounded-md")}>
                    Load more products
                  </Link>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
