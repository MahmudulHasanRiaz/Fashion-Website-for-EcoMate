import Link from "next/link";
import { ArchiveFilters } from "@/components/storefront/ArchiveFilters";
import { ProductCard } from "@/components/storefront/ProductCard";
import type { Metadata } from "next";
import { brandFacets, categoryTree, listProducts, priceRange, publishedProductCount, tagFacets, type SortMode } from "@/server/catalog/queries";

export const dynamic = "force-dynamic";
type SP = Record<string, string | string[] | undefined>;
const arr = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : undefined);
const num = (v: string | string[] | undefined) => (typeof v === "string" && v ? Math.round(Number(v) * 100) : undefined);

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
  const categorySlug = typeof sp.category === "string" && sp.category ? sp.category : undefined;
  const [result, categories, brands, tags, price, publishedTotal] = await Promise.all([
    listProducts({
      categorySlug,
      brandSlugs: arr(sp.brand), tagSlugs: arr(sp.tag),
      minPrice: num(sp.min), maxPrice: num(sp.max),
      q: typeof sp.q === "string" ? sp.q : undefined,
      sort: (typeof sp.sort === "string" ? sp.sort : "default") as SortMode,
      page: typeof sp.page === "string" ? Number(sp.page) : 1,
      onlySale: sp.sale === "1",
    }),
    categoryTree(), brandFacets(categorySlug), tagFacets(categorySlug), priceRange(), publishedProductCount(),
  ]);
  const pageHref = (page: number) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) {
      if (k === "page") continue;
      if (Array.isArray(v)) v.forEach((x) => params.append(k, x));
      else if (v) params.set(k, v);
    }
    params.set("page", String(page));
    return `/shop?${params.toString()}`;
  };
  const activeCategory = categorySlug ? categories.find((c) => c.slug === categorySlug) : undefined;
  const parentCategory = activeCategory?.parentId
    ? categories.find((c) => c.id === activeCategory.parentId)
    : undefined;
  const heading = sp.sale === "1" ? "Sale" : activeCategory ? activeCategory.name : "Shop";
  const storeEmpty = publishedTotal === 0;
  const hasFilters = Boolean(categorySlug || sp.brand || sp.tag || sp.q || sp.min || sp.max || sp.sale);
  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
        <Link href="/" className="hover:underline">Home</Link>
        {" / "}
        {activeCategory ? (
          <>
            <Link href="/shop" className="hover:underline">Shop</Link>
            {parentCategory && (
              <>
                {" / "}
                <Link href={`/shop?category=${parentCategory.slug}`} className="hover:underline">{parentCategory.name}</Link>
              </>
            )}
            {" / "}
            <span aria-current="page" className="font-medium text-foreground">{activeCategory.name}</span>
          </>
        ) : (
          <span aria-current="page" className="font-medium text-foreground">{heading}</span>
        )}
      </nav>
      <h1 className="mt-2 text-2xl font-bold">{heading}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {storeEmpty ? "No products yet" : `${result.total} ${result.total === 1 ? "product" : "products"}`}
      </p>
      <div className={`mt-6 grid gap-8 ${storeEmpty ? "" : "md:grid-cols-[240px_1fr]"}`}>
        {!storeEmpty && (
          <aside className="md:sticky md:top-20 md:max-h-[calc(100svh-6rem)] md:self-start md:overflow-y-auto md:pr-1">
            <details className="md:hidden">
              <summary className="flex min-h-11 cursor-pointer items-center justify-center rounded-full border border-border px-4 py-2.5 text-center text-sm font-semibold">Filters</summary>
              <div className="mt-4"><ArchiveFilters categories={categories} brands={brands} tags={tags} price={price} current={sp} idPrefix="mobile" /></div>
            </details>
            <div className="hidden md:block"><ArchiveFilters categories={categories} brands={brands} tags={tags} price={price} current={sp} idPrefix="desktop" /></div>
          </aside>
        )}
        <section>
          {result.items.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-muted-foreground">
                {storeEmpty
                  ? "This store has no products yet. Please check back soon."
                  : activeCategory
                    ? `No products in ${activeCategory.name} match your filters.`
                    : "No products match your filters."}
              </p>
              {!storeEmpty && hasFilters && (
                <Link href="/shop" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-brand px-6 py-3 text-sm font-semibold text-brand-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                  Clear all filters
                </Link>
              )}
            </div>
          ) : view === "grid" ? (
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {result.items.map((p) => <ProductCard key={p.id} product={p} />)}
            </div>
          ) : (
            <div className="space-y-4">
              {result.items.map((p) => (
                <div key={p.id} className="grid grid-cols-[110px_1fr] gap-4">
                  <ProductCard product={p} />
                  <div className="pt-1 text-sm text-muted-foreground">
                    <p>{p.category}</p><p>SKU: {p.sku}</p>
                    <p>{p.inStock ? "In stock" : "Out of stock"}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
          {result.pages > 1 && (
            <nav className="mt-10 flex items-center justify-center gap-2 text-sm font-medium" aria-label="Pagination">
              {result.page > 1 && <Link className="inline-flex min-h-11 items-center rounded-full border border-border px-4 py-2" href={pageHref(result.page - 1)}>Previous</Link>}
              <span>Page {result.page} of {result.pages}</span>
              {result.page < result.pages && <Link className="inline-flex min-h-11 items-center rounded-full border border-border px-4 py-2" href={pageHref(result.page + 1)}>Next</Link>}
            </nav>
          )}
        </section>
      </div>
    </div>
  );
}
