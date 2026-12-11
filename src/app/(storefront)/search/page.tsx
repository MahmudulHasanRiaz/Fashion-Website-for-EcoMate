import { ProductCard } from "@/components/storefront/ProductCard";
import { searchProducts } from "@/server/catalog/queries";
export const dynamic = "force-dynamic";
export const metadata = { title: "Search" };
export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const results = q ? await searchProducts(q) : [];
  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <h1 className="text-2xl font-bold">Search</h1>
      <form method="get" action="/search" className="mt-4 flex gap-2">
        <input name="q" defaultValue={q} placeholder="Search by name, brand or SKU" autoFocus
          className="min-h-11 min-w-0 flex-1 rounded-full border border-border bg-background px-5 py-3 text-base outline-none focus-visible:outline-2 focus-visible:outline-brand" />
        <button className="min-h-11 rounded-full bg-brand px-6 text-sm font-semibold text-brand-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Search</button>
      </form>
      {q && <p className="mt-4 text-sm text-muted-foreground">{results.length} results for “{q}”</p>}
      {q && results.length === 0
        ? <p className="py-14 text-center text-muted-foreground">Nothing found. Try a different word or SKU.</p>
        : <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">{results.map((p) => <ProductCard key={p.id} product={p} />)}</div>}
    </div>
  );
}
