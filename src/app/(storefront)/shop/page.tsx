import Link from "next/link";
import { ChevronLeft, ChevronRight, LayoutGrid, List, X } from "lucide-react";
import { ArchiveFilters } from "@/components/storefront/ArchiveFilters";
import { AutoSubmitSelect, ShopFilters } from "@/components/storefront/ShopFilters";
import {
  breadcrumbCls, breadcrumbCurrentCls, breadcrumbLinkCls, chipCls, containerWide,
  filterChipCls, pageNumCls, pageNumCurrentCls, paginationCls,
} from "@/components/storefront/recipes";
import { ProductCard } from "@/components/storefront/ProductCard";
import type { Metadata } from "next";
import { brandFacets, categoryTree, listProducts, priceRange, publishedProductCount, SORT_MODES, tagFacets, type SortMode } from "@/server/catalog/queries";
import { buttonClasses } from "@/components/ui/classes";
import { EmptyState } from "@/components/ui/empty-state";
import { activeFilterChips, paginationWindow, parsePriceRange } from "@/features/shop/filter-params";
import { formatMoney } from "@/lib/money";
import { loadStoreConfig } from "@/server/settings/load";

export const dynamic = "force-dynamic";
type SP = Record<string, string | string[] | undefined>;
const arr = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : undefined);

export async function generateMetadata({ searchParams }: { searchParams: Promise<SP> }): Promise<Metadata> {
  const sp = await searchParams;
  if (sp.sale === "1") return {
    title: "Sale", description: "Discounted fashion, cash on delivery all over Bangladesh.",
    alternates: { canonical: "/shop?sale=1" },
    openGraph: { title: "Sale", url: "/shop?sale=1", type: "website" },
  };
  const slug = typeof sp.category === "string" ? sp.category : "";
  if (slug) {
    const categories = await categoryTree().catch(() => []);
    const cat = categories.find((c) => c.slug === slug);
    if (cat) return {
      title: cat.name,
      description: `Shop ${cat.name} — cash on delivery all over Bangladesh.`,
      alternates: { canonical: `/shop?category=${encodeURIComponent(slug)}` },
      openGraph: { title: cat.name, url: `/shop?category=${encodeURIComponent(slug)}`, type: "website" },
    };
  }
  return {
    title: "Shop", description: "Shop the full collection — cash on delivery all over Bangladesh.",
    alternates: { canonical: "/shop" },
    openGraph: { title: "Shop", url: "/shop", type: "website" },
  };
}

export default async function ShopPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const view = sp.view === "list" ? "list" : "grid";
  const sort = (SORT_MODES.some((s) => s.value === sp.sort) ? sp.sort : "default") as SortMode;
  const categorySlug = typeof sp.category === "string" && sp.category ? sp.category : undefined;
  const price = parsePriceRange(sp.min, sp.max);
  const [result, categories, brands, tags, priceBounds, publishedTotal, config] = await Promise.all([
    listProducts({
      categorySlug,
      brandSlugs: arr(sp.brand), tagSlugs: arr(sp.tag),
      minPrice: price.min, maxPrice: price.max,
      q: typeof sp.q === "string" ? sp.q : undefined,
      sort,
      page: typeof sp.page === "string" ? Math.max(1, Number(sp.page) || 1) : 1,
      onlySale: sp.sale === "1",
    }),
    categoryTree(), brandFacets(categorySlug), tagFacets(categorySlug), priceRange(), publishedProductCount(), loadStoreConfig(),
  ]);
  const hrefWith = (patch: Record<string, string | null>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) {
      if (k in patch) continue;
      if (Array.isArray(v)) v.forEach((x) => params.append(k, x));
      else if (v) params.set(k, v);
    }
    for (const [k, v] of Object.entries(patch)) if (v) params.set(k, v);
    const qs = params.toString();
    return qs ? `/shop?${qs}` : "/shop";
  };
  const activeCategory = categorySlug ? categories.find((c) => c.slug === categorySlug) : undefined;
  const parentCategory = activeCategory?.parentId
    ? categories.find((c) => c.id === activeCategory.parentId) : undefined;
  const heading = sp.sale === "1" ? "Sale" : activeCategory ? activeCategory.name : "Shop";
  const storeEmpty = publishedTotal === 0;
  const chips = activeFilterChips(sp, {
    categories: new Map(categories.map((c) => [c.slug, c.name])),
    brands: new Map(brands.map((b) => [b.slug, b.name])),
    tags: new Map(tags.map((t) => [t.slug, t.name])),
  }, formatMoney);
  const hiddenInputs = (exclude: string[]) => Object.entries(sp)
    .filter(([k, v]) => v && !exclude.includes(k))
    .flatMap(([k, v]) => (Array.isArray(v) ? v : [v!]).map((x, i) => (
      <input key={`${k}-${i}`} type="hidden" name={k} value={x} />
    )));
  const viewBtn = (active: boolean) =>
    `grid h-10 w-10 place-items-center rounded-sm focus-visible:outline-2 focus-visible:outline-ring ${active ? "bg-brand text-brand-foreground" : "hover:bg-surface-hover"}`;
  // Lateral category movement without going back to the drawer (ASOS):
  // children of the active category, or siblings when a child is active.
  const chipCategories = activeCategory
    ? (categories.some((c) => c.parentId === activeCategory.id)
        ? categories.filter((c) => c.parentId === activeCategory.id)
        : parentCategory
          ? categories.filter((c) => c.parentId === parentCategory.id)
          : [])
    : [];

  return (
    <div className={`${containerWide} py-4 sm:py-6`}>
      <nav aria-label="Breadcrumb" className={breadcrumbCls}>
        <Link href="/" className={breadcrumbLinkCls}>Home</Link>
        <span aria-hidden className="mx-1">/</span>
        {activeCategory ? (
          <>
            <Link href="/shop" className={breadcrumbLinkCls}>Shop</Link>
            {parentCategory && (
              <>
                <span aria-hidden className="mx-1">/</span>
                <Link href={`/shop?category=${parentCategory.slug}`} className={breadcrumbLinkCls}>{parentCategory.name}</Link>
              </>
            )}
            <span aria-hidden className="mx-1">/</span>
            <span aria-current="page" className={breadcrumbCurrentCls}>{activeCategory.name}</span>
          </>
        ) : (
          <span aria-current="page" className={breadcrumbCurrentCls}>{heading}</span>
        )}
      </nav>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
        <h1 className="min-w-0 truncate font-bold">{heading}</h1>
        <p className="text-sm tabular-nums text-muted-foreground" role="status">
          {storeEmpty ? "No products yet" : `${result.total} ${result.total === 1 ? "product" : "products"}`}
          {price.adjusted ? " · Price range adjusted (min was above max)" : ""}
        </p>
      </div>
      {chipCategories.length > 0 && (
        <nav aria-label="Sub-categories"
          className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:px-0 [&::-webkit-scrollbar]:hidden">
          {parentCategory && activeCategory?.parentId ? (
            <Link href={`/shop?category=${parentCategory.slug}`} className={chipCls(false)}>
              All {parentCategory.name}
            </Link>
          ) : null}
          {chipCategories.map((c) => (
            <Link key={c.id} href={`/shop?category=${c.slug}`}
              aria-current={activeCategory?.slug === c.slug ? "page" : undefined}
              className={chipCls(activeCategory?.slug === c.slug)}>
              {c.name}
              <span className={`tabular-nums ${activeCategory?.slug === c.slug ? "opacity-80" : "text-muted-foreground"}`}>{c.count}</span>
            </Link>
          ))}
        </nav>
      )}

      {storeEmpty ? (
        <div className="mt-8">
          <EmptyState title="No products yet"
            body="This store has no products yet. Message us and we will tell you when the first collection lands."
            actionHref="/contact" actionLabel="Contact us" />
        </div>
      ) : (
        <div className="mt-3 grid gap-x-8 gap-y-4 lg:grid-cols-[250px_1fr]">
          {/* Filter panel renders once: drawer below lg, sticky sidebar
              above; toolbar (Filters + sort + view) sticks under header. */}
          <ShopFilters activeCount={chips.length} toolbar={(
            <>
              <form method="get" action="/shop" className="flex min-w-0 flex-1 items-center gap-2">
                {hiddenInputs(["sort", "page"])}
                <label htmlFor="shop-sort" className="sr-only">Sort products</label>
                {/* key: uncontrolled select must reset when sort changes via nav */}
                <AutoSubmitSelect key={sort} id="shop-sort" name="sort" defaultValue={sort}>
                  {SORT_MODES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </AutoSubmitSelect>
                <noscript><button className={buttonClasses("outline", "shrink-0")}>Sort</button></noscript>
              </form>
              <div className="ml-auto flex shrink-0 items-center gap-0.5 rounded-md bg-surface p-0.5" role="group" aria-label="View">
                <Link href={hrefWith({ view: null, page: null })} aria-label="Grid view" aria-current={view === "grid" ? "true" : undefined} className={viewBtn(view === "grid")}>
                  <LayoutGrid size={16} aria-hidden />
                </Link>
                <Link href={hrefWith({ view: "list", page: null })} aria-label="List view" aria-current={view === "list" ? "true" : undefined} className={viewBtn(view === "list")}>
                  <List size={16} aria-hidden />
                </Link>
              </div>
            </>
          )}>
            <ArchiveFilters categories={categories} brands={brands} tags={tags} price={priceBounds} current={sp} currencySymbol={config.currency.symbol} />
          </ShopFilters>
          <section className="min-w-0 lg:col-start-2 lg:row-start-2">
            {chips.length > 0 && (
              <div className="mb-4 flex flex-wrap items-center gap-2" aria-label="Active filters">
                <span className="text-sm font-semibold tabular-nums">{chips.length} active {chips.length === 1 ? "filter" : "filters"}:</span>
                {chips.map((chip) => (
                  <Link key={chip.key} href={chip.href} aria-label={`Remove filter ${chip.label}`}
                    className={filterChipCls}>
                    {chip.label} <X size={14} aria-hidden />
                  </Link>
                ))}
                <Link href="/shop" className="inline-flex min-h-10 items-center px-2 text-sm font-semibold underline">Clear all</Link>
              </div>
            )}
            {result.items.length === 0 ? (
              <EmptyState title="No products match"
                body={activeCategory
                  ? `No products in ${activeCategory.name} match your filters. Try removing a filter.`
                  : "No products match your filters. Try removing a filter."}
                actionHref={chips.length ? "/shop" : undefined}
                actionLabel={chips.length ? "Clear all filters" : undefined} />
            ) : view === "grid" ? (
              <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 sm:gap-x-4 xl:grid-cols-4">
                {result.items.map((p) => <ProductCard key={p.id} product={p} />)}
              </div>
            ) : (
              // True list: one full-width row per product at every breakpoint.
              <div className="grid max-w-3xl">
                {result.items.map((p) => <ProductCard key={p.id} product={p} layout="list" />)}
              </div>
            )}
            {result.pages > 1 && (
              <nav className={paginationCls} aria-label="Pagination">
                {result.page > 1
                  ? <Link className={buttonClasses("outline")} href={hrefWith({ page: String(result.page - 1) })} aria-label="Previous page"><ChevronLeft size={16} aria-hidden /><span className="hidden sm:inline">Previous</span></Link>
                  : <span aria-disabled="true" className={`${buttonClasses("outline")} pointer-events-none opacity-40`}><ChevronLeft size={16} aria-hidden /><span className="hidden sm:inline">Previous</span></span>}
                {paginationWindow(result.page, result.pages).map((n, i) => n === "…"
                  ? <span key={`e${i}`} aria-hidden className="px-1 text-muted-foreground">…</span>
                  : n === result.page
                    ? <span key={n} aria-current="page" className={pageNumCurrentCls}>{n}</span>
                    : <Link key={n} href={hrefWith({ page: String(n) })} aria-label={`Page ${n}`}
                        className={pageNumCls}>{n}</Link>)}
                {result.page < result.pages
                  ? <Link className={buttonClasses("outline")} href={hrefWith({ page: String(result.page + 1) })} aria-label="Next page"><span className="hidden sm:inline">Next</span><ChevronRight size={16} aria-hidden /></Link>
                  : <span aria-disabled="true" className={`${buttonClasses("outline")} pointer-events-none opacity-40`}><span className="hidden sm:inline">Next</span><ChevronRight size={16} aria-hidden /></span>}
              </nav>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
