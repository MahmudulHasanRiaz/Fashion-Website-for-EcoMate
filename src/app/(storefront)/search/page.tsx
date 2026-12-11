import Link from "next/link";
import { Search, X } from "lucide-react";
import { ProductCard } from "@/components/storefront/ProductCard";
import { ProductRail } from "@/components/storefront/ProductRail";
import { listProducts, popularSearches, SEARCH_SORTS, searchProductsPaged, type SearchSort } from "@/server/catalog/queries";
import { buttonClasses, inputCls } from "@/components/ui/classes";
import { EmptyState } from "@/components/ui/empty-state";
import { paginationWindow } from "@/features/shop/filter-params";
import { PRODUCT_GRID } from "@/features/catalog/types";
import { SearchTrack } from "@/components/storefront/SearchTrack";
export const dynamic = "force-dynamic";
export const metadata = { title: "Search" };

export default async function SearchPage({ searchParams }: {
  searchParams: Promise<{ q?: string; page?: string; sort?: string }>;
}) {
  const { q = "", page: pageRaw, sort: sortRaw } = await searchParams;
  const sort = (SEARCH_SORTS.some((s) => s.value === sortRaw) ? sortRaw : "relevance") as SearchSort;
  const page = Math.max(1, Number(pageRaw) || 1);
  const [result, popular, trending] = await Promise.all([
    q ? searchProductsPaged(q, { page, sort }) : Promise.resolve(null),
    popularSearches(),
    q ? Promise.resolve(null) : listProducts({ sort: "best-selling", perPage: 10 }),
  ]);
  const hrefWith = (patch: Record<string, string | null>) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (sort !== "relevance") params.set("sort", sort);
    for (const [k, v] of Object.entries(patch)) {
      if (v) params.set(k, v); else params.delete(k);
    }
    return `/search?${params.toString()}`;
  };
  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <h1 className="font-bold">Search</h1>
      <form method="get" action="/search" role="search" className="mt-4 flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search size={17} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input aria-label="Search by name, brand or SKU" autoComplete="off" name="q" defaultValue={q} type="search"
            placeholder="Search by name, brand or SKU" className={`${inputCls} !pl-9 ${q ? "!pr-12" : ""}`} />
          {q ? (
            <Link href="/search" aria-label="Clear search"
              className="absolute right-1 top-1/2 grid min-h-11 min-w-11 -translate-y-1/2 place-items-center rounded-full hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
              <X size={16} aria-hidden />
            </Link>
          ) : null}
        </div>
        <button className={buttonClasses("primary", "shrink-0")}>Search</button>
      </form>

      {!q && (
        <>
          {popular.length > 0 && (
            <section className="mt-8">
              <h2 className="text-lg font-bold">Popular searches</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {popular.map((term) => (
                  <Link key={term} href={`/search?q=${encodeURIComponent(term)}`}
                    className="inline-flex min-h-11 items-center rounded-full border border-border-strong px-4 text-sm font-medium hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
                    {term}
                  </Link>
                ))}
              </div>
            </section>
          )}
          {trending && trending.items.length > 0 ? (
            <section className="mt-10">
              <h2>Trending now</h2>
              <div className="mt-4"><ProductRail products={trending.items} label="Trending products" /></div>
            </section>
          ) : (
            <div className="mt-8">
              <EmptyState title="Nothing to search yet" body="Products will appear here once the catalogue is ready."
                actionHref="/contact" actionLabel="Contact us" />
            </div>
          )}
        </>
      )}

      {q && result && (
        <>
          <SearchTrack query={q} items={result.items.map((p) => ({ sku: p.sku, name: p.name, pricePoisha: p.price }))} />
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <p className="text-sm text-muted-foreground" role="status">
              {result.total} {result.total === 1 ? "result" : "results"} for “{q}”
              {result.pages > 1 ? ` · page ${result.page} of ${result.pages}` : ""}
            </p>
            {result.total > 0 && (
              <form method="get" action="/search" className="ml-auto flex items-center gap-2">
                <input type="hidden" name="q" value={q} />
                <label htmlFor="search-sort" className="sr-only">Sort results</label>
                <select id="search-sort" name="sort" defaultValue={sort} className={`${inputCls} !w-auto`}>
                  {SEARCH_SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
                <button className={buttonClasses("outline", "shrink-0")}>Sort</button>
              </form>
            )}
          </div>
          {result.items.length === 0 ? (
            <div className="mt-6 grid gap-6">
              <EmptyState title="Nothing found" body={`No products match “${q}”. Try a different word, brand or SKU.`}
                actionHref="/shop" actionLabel="Browse the shop" />
              {popular.length > 0 && (
                <div>
                  <p className="text-sm font-semibold">Popular searches</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {popular.map((term) => (
                      <Link key={term} href={`/search?q=${encodeURIComponent(term)}`}
                        className="inline-flex min-h-11 items-center rounded-full border border-border-strong px-4 text-sm font-medium hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
                        {term}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className={`mt-6 ${PRODUCT_GRID}`}>
                {result.items.map((p) => <ProductCard key={p.id} product={p} />)}
              </div>
              {result.pages > 1 && (
                <nav className="mt-10 flex flex-wrap items-center justify-center gap-1.5 text-sm font-medium" aria-label="Pagination">
                  {result.page > 1
                    ? <Link className={buttonClasses("outline")} href={hrefWith({ page: String(result.page - 1) })}>Previous</Link>
                    : <span aria-disabled="true" className={`${buttonClasses("outline")} pointer-events-none opacity-40`}>Previous</span>}
                  {paginationWindow(result.page, result.pages).map((n, i) => n === "…"
                    ? <span key={`e${i}`} aria-hidden className="px-1 text-muted-foreground">…</span>
                    : n === result.page
                      ? <span key={n} aria-current="page" className="grid min-h-11 min-w-11 place-items-center rounded-full bg-brand font-bold text-brand-foreground">{n}</span>
                      : <Link key={n} href={hrefWith({ page: String(n) })} aria-label={`Page ${n}`}
                          className="grid min-h-11 min-w-11 place-items-center rounded-full hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">{n}</Link>)}
                  {result.page < result.pages
                    ? <Link className={buttonClasses("outline")} href={hrefWith({ page: String(result.page + 1) })}>Next</Link>
                    : <span aria-disabled="true" className={`${buttonClasses("outline")} pointer-events-none opacity-40`}>Next</span>}
                </nav>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
