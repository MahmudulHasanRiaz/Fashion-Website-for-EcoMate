import { ProductCard } from "@/components/storefront/ProductCard";
import { searchProducts } from "@/server/catalog/queries";
import { inputCls } from "@/components/ui/classes";
import { SubmitButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
export const dynamic = "force-dynamic";
export const metadata = { title: "Search" };
export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const results = q ? await searchProducts(q) : [];
  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <h1 className="font-bold">Search</h1>
      <form method="get" action="/search" className="mt-4 flex gap-2">
        <input aria-label="Search by name, brand or SKU" autoComplete="off" name="q" defaultValue={q} type="search" placeholder="Search by name, brand or SKU"
          className={`${inputCls} min-w-0 flex-1}`} />
        <SubmitButton pendingLabel="Working...">Search</SubmitButton>
      </form>
      {q && <p className="mt-4 text-sm text-muted-foreground">{results.length} results for “{q}”</p>}
      {q && results.length === 0
        ? <div className="mt-6"><EmptyState title="Nothing found" body="Try a different word, brand or SKU." actionHref="/shop" actionLabel="Browse the shop" /></div>
        : <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">{results.map((p) => <ProductCard key={p.id} product={p} />)}</div>}
    </div>
  );
}
