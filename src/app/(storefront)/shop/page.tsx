import Link from "next/link";
import { LayoutGrid, List, X } from "lucide-react";
import { ArchiveFilters } from "@/components/storefront/ArchiveFilters";
import { ShopFilters } from "@/components/storefront/ShopFilters";
import { ProductCard } from "@/components/storefront/ProductCard";
import type { Metadata } from "next";
import { brandFacets, categoryTree, listProducts, priceRange, publishedProductCount, SORT_MODES, tagFacets, type SortMode } from "@/server/catalog/queries";
import { buttonClasses, inputCls } from "@/components/ui/classes";
import { EmptyState } from "@/components/ui/empty-state";
import { activeFilterChips, paginationWindow, parsePriceRange } from "@/features/shop/filter-params";
import { formatMoney } from "@/lib/money";

export const dynamic = "force-dynamic";
type SP = Record<string, string | string[] | undefined>;
const arr = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : undefined);

export async function generateMetadata({ searchParams }: { searchParams: Promise<SP> }): Promise<Metadata> {
  const sp = await searchParams;
  if (sp.sale === "1") return { title: "Sale" };
  const slug = typeof sp.category === "string" ? sp.category : "";
  if (slug) {
    const categories = await categoryTree().catch(() => []);
    const cat = categories.find((c) => c.slug === slug);
    if (cat) return { title: cat.name };
  }
  return { title: "Shop" };
}

export default async function ShopPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const view = sp.view === "list" ? "list" : "grid";
  const sort = (SORT_MODES.some((s) => s.value === sp.sort) ? sp.sort : "default") as SortMode;
  const categorySlug = typeof sp.category === "string" && sp.category ? sp.category : undefined;
  const price = parsePriceRange(sp.min, sp.max);
  const [result, categories, brands, tags, priceBounds, publishedTotal] = await Promise.all([
    listProducts({
      categorySlug,
      brandSlugs: arr(sp.brand), tagSlugs: arr(sp.tag),
      minPrice: price.min, maxPrice: price.max,
      q: typeof sp.q === "string" ? sp.q : undefined,
      sort,
      page: typeof sp.page === "string" ? Math.max(1, Number(sp.page) || 1) : 1,
      onlySale: sp.sale === "1",
    }),
    categoryTree(), brandFacets(categorySlug), tagFacets(categorySlug), priceRange(), publishedProductCount(),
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
    `grid min-h-11 min-w-11 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-ring ${active ? "bg-brand text-brand-foreground" : "hover:bg-surface"}`;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center text-sm text-muted-foreground">
        <Link href="/" className="flex min-h-11 items-center hover:underline">Home</Link>
        <span aria-hidden className="mx-1">/</span>
        {activeCategory ? (
          <>
            <Link href="/shop" className="flex min-h-11 items-center hover:underline">Shop</Link>
            {parentCategory && (
              <>
                <span aria-hidden className="mx-1">/</span>
                <Link href={`/shop?category=${parentCategory.slug}`} className="flex min-h-11 items-center hover:underline">{parentCategory.name}</Link>
              </>
            )}
            <span aria-hidden className="mx-1">/</span>
            <span aria-current="page" className="font-medium text-foreground">{activeCategory.name}</span>
          </>
        ) : (
          <span aria-current="page" className="font-medium text-foreground">{heading}</span>
        )}
      </nav>
      <h1 className="font-bold">{heading}</h1>
      <p className="mt-1 text-sm text-muted-foreground" role="status">
        {storeEmpty ? "No products yet" : `${result.total} ${result.total === 1 ? "product" : "products"}`}
        {price.adjusted ? " · Price range adjusted (min was above max)" : ""}
      </p>

      {storeEmpty ? (
        <div className="mt-8">
          <EmptyState title="No products yet"
            body="This store has no products yet. Message us and we will tell you when the first collection lands."
            actionHref="/contact" actionLabel="Contact us" />
        </div>
      ) : (
        <div className="mt-4 grid gap-x-8 gap-y-4 lg:grid-cols-[250px_1fr]">
          {/* Filter panel renders once: drawer below lg, sticky sidebar above. */}
          <ShopFilters activeCount={chips.length}>
            <ArchiveFilters categories={categories} brands={brands} tags={tags} price={priceBounds} current={sp} />
          </ShopFilters>
          <div className="flex flex-wrap items-center gap-2 lg:col-start-2 lg:row-start-1">
              <form method="get" action="/shop" className="flex min-w-0 flex-1 items-center gap-2 sm:flex-none">
                {hiddenInputs(["sort", "page"])}
                <label htmlFor="shop-sort" className="sr-only">Sort products</label>
                <select id="shop-sort" name="sort" defaultValue={sort} className={`${inputCls} !w-auto min-w-0 flex-1 sm:flex-none`}>
                  {SORT_MODES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
                <button className={buttonClasses("outline", "shrink-0")}>Sort</button>
              </form>
              <div className="ml-auto flex items-center gap-1 rounded-full border border-border p-0.5" role="group" aria-label="View">
                <Link href={hrefWith({ view: null, page: null })} aria-label="Grid view" aria-current={view === "grid" ? "true" : undefined} className={viewBtn(view === "grid")}>
                  <LayoutGrid size={17} aria-hidden />
                </Link>
                <Link href={hrefWith({ view: "list", page: null })} aria-label="List view" aria-current={view === "list" ? "true" : undefined} className={viewBtn(view === "list")}>
                  <List size={17} aria-hidden />
                </Link>
              </div>
          </div>
          <section className="min-w-0 lg:col-start-2 lg:row-start-2">
            {chips.length > 0 && (
              <div className="mb-5 flex flex-wrap items-center gap-2" aria-label="Active filters">
                <span className="text-sm font-semibold">{chips.length} active {chips.length === 1 ? "filter" : "filters"}:</span>
                {chips.map((chip) => (
                  <Link key={chip.key} href={chip.href} aria-label={`Remove filter ${chip.label}`}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-surface px-3.5 text-sm font-medium hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-ring">
                    {chip.label} <X size={14} aria-hidden />
                  </Link>
                ))}
                <Link href="/shop" className="inline-flex min-h-11 items-center px-2 text-sm font-semibold underline">Clear all</Link>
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
              <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-4 xl:grid-cols-4 2xl:grid-cols-5">
                {result.items.map((p) => <ProductCard key={p.id} product={p} />)}
              </div>
            ) : (
              <div className="grid gap-3 xl:grid-cols-2">
                {result.items.map((p) => <ProductCard key={p.id} product={p} layout="list" />)}
              </div>
            )}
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
          </section>
        </div>
      )}
    </div>
  );
}
