import Link from "next/link";
import { sql } from "drizzle-orm";
import { Search, X } from "lucide-react";
import { ProductCard } from "@/components/storefront/ProductCard";
import { ProductRail } from "@/components/storefront/ProductRail";
import { listProducts, popularSearches, SEARCH_SORTS, searchProductsPaged, type SearchSort } from "@/server/catalog/queries";
import { getDb, isDbConfigured } from "@/server/db";
import { buttonClasses, inputCls } from "@/components/ui/classes";
import { EmptyState } from "@/components/ui/empty-state";
import { loadMoreState, loadedPages, sortLabel, LOAD_MORE_PER_PAGE } from "@/features/shop/filter-params";
import { sortSizes } from "@/features/catalog/size-order";
import { PRODUCT_GRID, type ProductSummary } from "@/features/catalog/types";
import { SearchTrack } from "@/components/storefront/SearchTrack";
import { AutoSubmitSelect } from "@/components/storefront/ShopFilters";
import { chipCls, containerWide } from "@/components/storefront/recipes";
import { loadStoreConfig } from "@/server/settings/load";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Search", alternates: { canonical: "/search" } };

/**
 * Card enrichment local to this page (queries.ts owned elsewhere): brand,
 * approved-review rating, in-stock sizes, variant price span for the
 * summaries search already returned. Best-effort — cards omit absent data.
 */
async function enrichCards(items: ProductSummary[]): Promise<ProductSummary[]> {
  if (!items.length || !isDbConfigured()) return items;
  try {
    const ids = items.map((i) => i.id);
    const inList = sql.join(ids.map((id) => sql`${id}`), sql`, `);
    const [brandRows, varRows, ratingRows] = await Promise.all([
      getDb().execute(sql`SELECT p.id, b.name AS brand_name FROM products p
        LEFT JOIN brands b ON b.id = p.brand_id WHERE p.id IN (${inList})`),
      getDb().execute(sql`SELECT product_id, size, price, stock_status FROM variants
        WHERE product_id IN (${inList})`),
      getDb().execute(sql`SELECT product_id, AVG(rating) AS avg_rating, COUNT(*) AS n
        FROM reviews WHERE product_id IN (${inList}) AND status = 'approved' GROUP BY product_id`),
    ]);
    const brands = new Map((brandRows[0] as unknown as Record<string, unknown>[])
      .map((r) => [String(r.id), r.brand_name ? String(r.brand_name) : null]));
    const ratings = new Map((ratingRows[0] as unknown as Record<string, unknown>[])
      .map((r) => [String(r.product_id), r]));
    const varsBy = new Map<string, Record<string, unknown>[]>();
    for (const v of varRows[0] as unknown as Record<string, unknown>[]) {
      const list = varsBy.get(String(v.product_id)) ?? [];
      list.push(v); varsBy.set(String(v.product_id), list);
    }
    for (const item of items) {
      item.brand = brands.get(item.id) ?? null;
      const vars = varsBy.get(item.id) ?? [];
      item.sizes = sortSizes([...new Set(vars
        .filter((v) => v.stock_status === "in_stock")
        .map((v) => String(v.size ?? "").trim()).filter(Boolean))]);
      const prices = vars.map((v) => Number(v.price)).filter((n) => Number.isFinite(n));
      item.priceMin = prices.length ? Math.min(...prices) : null;
      item.priceMax = prices.length ? Math.max(...prices) : null;
      const rating = ratings.get(item.id);
      if (rating && Number(rating.n) > 0) {
        item.rating = Number(rating.avg_rating);
        item.ratingCount = Number(rating.n);
      }
    }
  } catch { /* enrichment only — search results still render */ }
  return items;
}

export default async function SearchPage({ searchParams }: {
  searchParams: Promise<{ q?: string; page?: string; sort?: string }>;
}) {
  const { q = "", page: pageRaw, sort: sortRaw } = await searchParams;
  const content = (await loadStoreConfig()).content;
  const query = q.trim();
  const sort = (SEARCH_SORTS.some((s) => s.value === sortRaw) ? sortRaw : "relevance") as SearchSort;
  // Load-more: `page` = pages loaded cumulatively (list grows in place,
  // scroll/context preserved). searchProductsPaged caps perPage, so fetch
  // each loaded page and concat.
  const pagesLoaded = Math.min(loadedPages(pageRaw), 10);
  const [result, popular, trending] = await Promise.all([
    query
      ? Promise.all(Array.from({ length: pagesLoaded }, (_, i) =>
          searchProductsPaged(query, { page: i + 1, perPage: LOAD_MORE_PER_PAGE, sort })))
          .then((pages) => ({
            items: [...new Map(pages.flatMap((p) => p.items).map((i) => [i.id, i])).values()],
            total: pages[0]?.total ?? 0,
          }))
      : Promise.resolve(null),
    popularSearches(),
    query ? Promise.resolve(null) : listProducts({ sort: "best-selling", perPage: 10 }),
  ]);
  // Zero results still get a way forward: trending rail, not a dead end.
  const zeroTrending = query && result && result.total === 0
    ? await listProducts({ sort: "best-selling", perPage: 10 }).catch(() => null)
    : null;
  const rail = trending ?? zeroTrending;
  if (result) await enrichCards(result.items);
  if (rail) await enrichCards(rail.items);
  const tryInstead = popular.filter((t) => t.toLowerCase() !== query.toLowerCase());
  const hrefWith = (patch: Record<string, string | null>) => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (sort !== "relevance") params.set("sort", sort);
    for (const [k, v] of Object.entries(patch)) {
      if (v) params.set(k, v); else params.delete(k);
    }
    return `/search?${params.toString()}`;
  };
  const { showing, hasMore, nextPage } = result
    ? loadMoreState(result.total, pagesLoaded) : { showing: 0, hasMore: false, nextPage: 2 };
  const popularChips = (terms: string[]) => (
    <div className="mt-3 flex flex-wrap gap-2">
      {terms.map((term) => (
        <Link key={term} href={`/search?q=${encodeURIComponent(term)}`} className={chipCls(false)}>
          {term}
        </Link>
      ))}
    </div>
  );

  return (
    <div className={`${containerWide} py-4 sm:py-6`}>
      <h1 className="break-words text-[1.375rem] font-bold leading-tight tracking-tight sm:text-2xl">
        {query ? <>Results for “{query}”</> : "Search"}
      </h1>
      {/* The page's single search box: compact height, subtle radius. */}
      <form method="get" action="/search" role="search" className="mt-4 flex gap-2 lg:max-w-2xl">
        <div className="relative min-w-0 flex-1">
          <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input aria-label="Search by name, brand or SKU" autoComplete="off" name="q" defaultValue={query} type="search"
            placeholder="Search by name, brand or SKU"
            className={`${inputCls} !h-10 rounded-md !pl-9 text-sm ${query ? "!pr-11" : ""}`} />
          {query ? (
            <Link href="/search" aria-label="Clear search"
              className="absolute right-0.5 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-md hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
              <X size={16} aria-hidden />
            </Link>
          ) : null}
        </div>
        <button className={buttonClasses("primary", "!h-10 shrink-0 rounded-md px-4")}>Search</button>
      </form>

      {!query && (
        <>
          {popular.length > 0 && (
            <section className="mt-8">
              <h2 className="text-base font-bold leading-snug tracking-tight sm:text-lg">Popular searches</h2>
              {popularChips(popular)}
            </section>
          )}
          {rail && rail.items.length > 0 ? (
            <section className="mt-8 md:mt-10">
              <h2 className="text-base font-bold leading-snug tracking-tight sm:text-lg">Trending now</h2>
              <div className="mt-3"><ProductRail products={rail.items} label="Trending products" /></div>
            </section>
          ) : (
            <div className="mt-8">
              <EmptyState title={content.emptySearchTitle} body={content.emptySearchBody || undefined}
                actionHref="/contact" actionLabel="Contact us" />
            </div>
          )}
        </>
      )}

      {query && result && (
        <>
          <SearchTrack query={query} items={result.items.map((p) => ({ sku: p.sku, name: p.name, pricePoisha: p.price }))} />
          <div className="mt-5 flex items-center gap-3">
            <p className="min-w-0 flex-1 text-sm tabular-nums text-muted-foreground" role="status">
              {result.total} {result.total === 1 ? "result" : "results"}
            </p>
            {result.total > 0 && (
              <form method="get" action="/search" className="flex shrink-0 items-center gap-2">
                <input type="hidden" name="q" value={query} />
                <label htmlFor="search-sort" className="sr-only">Sort results</label>
                <AutoSubmitSelect id="search-sort" name="sort" defaultValue={sort} className="w-36 sm:w-44">
                  {SEARCH_SORTS.map((s) => <option key={s.value} value={s.value}>{sortLabel(s.value, s.label)}</option>)}
                </AutoSubmitSelect>
                <noscript><button className={buttonClasses("outline", "!h-10 shrink-0 rounded-md")}>Sort</button></noscript>
              </form>
            )}
          </div>
          {result.items.length === 0 ? (
            <div className="mt-6 grid gap-8">
              <EmptyState title="Nothing found"
                body={`No products match “${query}”. Check the spelling, try a shorter word, or search by brand or SKU.`}
                actionHref="/shop" actionLabel="Browse the shop" />
              {tryInstead.length > 0 && (
                <section>
                  <h2 className="text-base font-bold leading-snug tracking-tight sm:text-lg">Try instead</h2>
                  {popularChips(tryInstead)}
                </section>
              )}
              {rail && rail.items.length > 0 && (
                <section>
                  <h2 className="text-base font-bold leading-snug tracking-tight sm:text-lg">Trending now</h2>
                  <div className="mt-3"><ProductRail products={rail.items} label="Trending products" /></div>
                </section>
              )}
            </div>
          ) : (
            <>
              <div className={`mt-6 ${PRODUCT_GRID}`}>
                {result.items.map((p) => <ProductCard key={p.id} product={p} />)}
              </div>
              <div className="mt-8 flex flex-col items-center gap-2">
                <p className="text-sm tabular-nums text-muted-foreground" role="status">
                  Showing {showing} of {result.total} {result.total === 1 ? "result" : "results"}
                </p>
                {hasMore && (
                  <Link href={hrefWith({ page: String(nextPage) })} scroll={false}
                    className={buttonClasses("outline", "w-full max-w-sm rounded-md")}>
                    Load more results
                  </Link>
                )}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
