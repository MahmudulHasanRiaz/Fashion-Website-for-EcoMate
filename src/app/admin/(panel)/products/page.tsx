import Link from "next/link";
import { desc, eq, like, or } from "drizzle-orm";
import { getDb } from "@/server/db";
import { products, categories } from "@/server/db/schema";
import { deleteProduct, removeDemoData } from "@/server/admin/actions";
import { DemoBanner, DemoDataButton } from "@/components/admin/DemoDataButton";
import { requireStaff } from "@/server/auth/session";
import { sql } from "drizzle-orm";
export const metadata = { title: "Products" };
import { loadStoreConfig } from "@/server/settings/load";
import { formatMoney } from "@/lib/money";
import { ConfirmButton, PageHeader, SavedBanner, btnCls, inputCls, SubmitButton } from "@/components/admin/ui";

export const dynamic = "force-dynamic";
export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; saved?: string; demo?: string; error?: string }> }) {
  const { q = "", status = "", saved, demo, error } = await searchParams;
  const db = getDb();
  const [rows, cats, config] = await Promise.all([
    db.select().from(products)
      .where(q ? or(like(products.name, `%${q}%`), like(products.sku, `%${q}%`)) : status ? eq(products.status, status) : undefined)
      .orderBy(desc(products.createdAt)).limit(100),
    db.select().from(categories), loadStoreConfig(),
  ]);
  const catName = new Map(cats.map((c) => [c.id, c.name]));
  const [demoRows] = await db.execute(sql`SELECT COUNT(*) AS c FROM products WHERE is_demo = 1`);
  const hasDemo = Number((demoRows as unknown as Record<string, unknown>[])[0]?.c ?? 0) > 0;
  const staff = await requireStaff().catch(() => null);
  const isOwner = (staff as { role?: string } | null)?.role === "owner";
  return (
    <div>
      <PageHeader title="Products">
        {hasDemo
          ? <form action={removeDemoData}><ConfirmButton label="Remove demo data" confirmLabel="Remove all demo data" /></form>
          : isOwner ? <DemoDataButton returnTo="/admin/products" /> : null}
        <Link href="/admin/products/new" className={btnCls}>New product</Link>
      </PageHeader>
      <SavedBanner saved={saved} />
      <DemoBanner demo={demo} />
      {error === "price-needed" && (
        <p role="alert" className="mb-4 rounded-md border border-danger bg-danger-surface px-3 py-2 text-sm font-medium">
          Product saved as draft: a published product needs a price above ৳0. Set a price, then publish.
        </p>
      )}
      {rows.length === 0 && !q && !status && (
        <section className="mb-4 rounded-xl border border-border bg-surface p-5">
          <h2 className="font-bold">No products yet</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Create your first product{isOwner ? ", or add demo data to preview the store with sample products" : ""}.
          </p>
          {isOwner && !hasDemo && <div className="mt-3"><DemoDataButton returnTo="/admin/products" /></div>}
        </section>
      )}
      <form className="mb-4 flex flex-wrap gap-2">
        <input aria-label="Search name or SKU" autoComplete="off" name="q" defaultValue={q} placeholder="Search name or SKU" className={`${inputCls} max-w-xs`} />
        <select name="status" defaultValue={status} className={`${inputCls} max-w-40`}>
          <option value="">All status</option><option value="published">Published</option><option value="draft">Draft</option>
        </select>
        <SubmitButton admin variant="outline">Filter</SubmitButton>
      </form>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[640px] text-sm">
          <thead><tr className="border-b border-border bg-surface text-left"><th className="p-3">Product</th><th className="p-3">Category</th><th className="p-3">Price</th><th className="p-3">Stock</th><th className="p-3">Status</th><th className="p-3" /></tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} className="border-b border-border last:border-0">
                <td className="p-3"><Link href={`/admin/products/${p.id}`} className="font-semibold hover:underline">{p.name}</Link>
                  <span className="block text-xs text-muted-foreground">{p.sku}{p.isDemo ? " · demo" : ""}{p.source === "ecomate" ? " · EcoMate" : ""}</span></td>
                <td className="p-3">{p.categoryId ? catName.get(p.categoryId) ?? "—" : "—"}</td>
                <td className="p-3">{formatMoney(p.price, config.currency.symbol)}</td>
                <td className="p-3">{p.inStock ? "In stock" : "Out"}</td>
                <td className="p-3 capitalize">{p.status}</td>
                <td className="p-3 text-right"><form action={deleteProduct}><input type="hidden" name="id" value={p.id} /><ConfirmButton /></form></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">No products found.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
