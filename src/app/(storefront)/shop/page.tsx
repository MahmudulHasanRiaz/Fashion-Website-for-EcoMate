import Link from "next/link";
import { ArchiveFilters } from "@/components/storefront/ArchiveFilters";
import { ProductCard } from "@/components/storefront/ProductCard";
import { brandFacets, categoryTree, listProducts, priceRange, tagFacets, type SortMode } from "@/server/catalog/queries";

export const dynamic = "force-dynamic";
type SP = Record<string, string | string[] | undefined>;
const arr = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : undefined);
const num = (v: string | string[] | undefined) => (typeof v === "string" && v ? Math.round(Number(v) * 100) : undefined);

export default async function ShopPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const view = sp.view === "list" ? "list" : "grid";
  const [result, categories, brands, tags, price] = await Promise.all([
    listProducts({
      categorySlug: typeof sp.category === "string" && sp.category ? sp.category : undefined,
      brandSlugs: arr(sp.brand), tagSlugs: arr(sp.tag),
      minPrice: num(sp.min), maxPrice: num(sp.max),
      q: typeof sp.q === "string" ? sp.q : undefined,
      sort: (typeof sp.sort === "string" ? sp.sort : "default") as SortMode,
      page: typeof sp.page === "string" ? Number(sp.page) : 1,
      onlySale: sp.sale === "1",
    }),
    categoryTree(), brandFacets(), tagFacets(), priceRange(),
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
  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <h1 className="text-2xl font-bold">{sp.sale === "1" ? "Sale" : "Shop"}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{result.total} products</p>
      <div className="mt-6 grid gap-8 md:grid-cols-[240px_1fr]">
        <aside className="md:sticky md:top-20 md:self-start">
          <details className="md:hidden">
            <summary className="cursor-pointer rounded-full border border-border px-4 py-2.5 text-center text-sm font-semibold">Filters</summary>
            <div className="mt-4"><ArchiveFilters categories={categories} brands={brands} tags={tags} price={price} current={sp} /></div>
          </details>
          <div className="hidden md:block"><ArchiveFilters categories={categories} brands={brands} tags={tags} price={price} current={sp} /></div>
        </aside>
        <section>
          {result.items.length === 0 ? (
            <p className="py-16 text-center text-muted-foreground">No products found. Try clearing filters.</p>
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
              {result.page > 1 && <Link className="rounded-full border border-border px-4 py-2" href={pageHref(result.page - 1)}>Previous</Link>}
              <span>Page {result.page} of {result.pages}</span>
              {result.page < result.pages && <Link className="rounded-full border border-border px-4 py-2" href={pageHref(result.page + 1)}>Next</Link>}
            </nav>
          )}
        </section>
      </div>
    </div>
  );
}
