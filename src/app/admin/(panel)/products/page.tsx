import Link from "next/link";
import { and, count, desc, eq, like, or } from "drizzle-orm";
import { getDb } from "@/server/db";
import { products, categories } from "@/server/db/schema";
import { deleteProduct, removeDemoData } from "@/server/admin/actions";
import { DemoBanner, DemoDataButton } from "@/components/admin/DemoDataButton";
import { requireStaff } from "@/server/auth/session";
import { sql } from "drizzle-orm";
export const metadata = { title: "Products" };
import { loadStoreConfig } from "@/server/settings/load";
import { formatMoney } from "@/lib/money";
import { ADMIN_PER_PAGE, clampPage, parsePage } from "@/lib/admin-list";
import { Badge, ConfirmButton, EmptyState, Field, PageHeader, SavedBanner, SearchableSelect, btnCls, inputCls, SubmitButton } from "@/components/admin/ui";
import { ClearFilters, MobileCard, Pagination, ResultsSummary } from "@/components/admin/list-ui";

export const dynamic = "force-dynamic";
export default async function ProductsPage({ searchParams }: {
  searchParams: Promise<{ q?: string; status?: string; category?: string; stock?: string; page?: string; saved?: string; demo?: string; error?: string }>;
}) {
  const { q = "", status = "", category = "", stock = "", saved, demo, error } = await searchParams;
  const requestedPage = parsePage((await searchParams).page);
  const db = getDb();
  // All filters combine (AND) — search no longer silently ignores status.
  const conds = [
    q ? or(like(products.name, `%${q}%`), like(products.sku, `%${q}%`)) : undefined,
    status ? eq(products.status, status) : undefined,
    category ? eq(products.categoryId, category) : undefined,
    stock === "in" ? eq(products.inStock, true) : stock === "out" ? eq(products.inStock, false) : undefined,
  ].filter(Boolean);
  const where = conds.length ? and(...conds) : undefined;
  const [totalRows, cats, config] = await Promise.all([
    db.select({ c: count() }).from(products).where(where),
    db.select().from(categories), loadStoreConfig(),
  ]);
  const total = totalRows[0]?.c ?? 0;
  const page = clampPage(requestedPage, total);
  const rows = await db.select().from(products).where(where)
    .orderBy(desc(products.createdAt)).limit(ADMIN_PER_PAGE).offset((page - 1) * ADMIN_PER_PAGE);
  const catName = new Map(cats.map((c) => [c.id, c.name]));
  const [demoRows] = await db.execute(sql`SELECT COUNT(*) AS c FROM products WHERE is_demo = 1`);
  const hasDemo = Number((demoRows as unknown as Record<string, unknown>[])[0]?.c ?? 0) > 0;
  const staff = await requireStaff().catch(() => null);
  const isOwner = (staff as { role?: string } | null)?.role === "owner";
  const filtersActive = Boolean(q || status || category || stock);
  const params = { q, status, category, stock };
  const stockBadge = (p: typeof rows[number]) => p.inStock
    ? <Badge tone="success">In stock</Badge> : <Badge tone="danger">Out of stock</Badge>;
  const statusBadge = (p: typeof rows[number]) => (
    <Badge tone={p.status === "published" ? "success" : "neutral"}>{p.status}</Badge>
  );
  const deleteAction = (p: typeof rows[number]) => p.source === "ecomate" ? (
    <span className="text-xs text-muted-foreground" title="Synced from EcoMate — manage it there">EcoMate managed</span>
  ) : (
    <form action={deleteProduct}>
      <input type="hidden" name="id" value={p.id} />
      <ConfirmButton title={`Delete “${p.name}”?`} body="The product and its variants are removed from the store. This cannot be undone." />
    </form>
  );
  return (
    <div>
      <PageHeader title="Products">
        {hasDemo
          ? <form action={removeDemoData}><ConfirmButton label="Remove demo data" confirmLabel="Remove all demo data"
              title="Remove all demo data?" body="Demo products, categories and content are removed. Your own data is not touched." /></form>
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
      {error === "synced-readonly" && (
        <p role="alert" className="mb-4 rounded-md border border-warning bg-warning-surface px-3 py-2 text-sm font-medium">
          This product is synced from EcoMate and is managed there. It stays sellable in this store.
        </p>
      )}
      <form className="mb-4 flex flex-wrap items-end gap-2" role="search">
        <Field label="Search" className="min-w-44 flex-1 sm:max-w-xs">
          <input autoComplete="off" name="q" defaultValue={q} placeholder="Name or SKU" className={inputCls} />
        </Field>
        <Field label="Status" className="w-36">
          <select name="status" defaultValue={status} className={inputCls}>
            <option value="">All status</option><option value="published">Published</option><option value="draft">Draft</option>
          </select>
        </Field>
        <Field label="Category" className="w-44">
          <SearchableSelect name="category" defaultValue={category} placeholder="All categories"
            options={cats.map((c) => ({ value: c.id, label: c.name }))} />
        </Field>
        <Field label="Stock" className="w-36">
          <select name="stock" defaultValue={stock} className={inputCls}>
            <option value="">All stock</option><option value="in">In stock</option><option value="out">Out of stock</option>
          </select>
        </Field>
        <SubmitButton admin variant="outline">Filter</SubmitButton>
        <ClearFilters href="/admin/products" active={filtersActive} />
      </form>
      <div className="mb-3"><ResultsSummary page={page} total={total} noun="products" /></div>
      {rows.length === 0 ? (
        filtersActive ? (
          <EmptyState title="No products match these filters"
            body="Try a different search, or clear the filters to see every product."
            actionHref="/admin/products" actionLabel="Clear filters" />
        ) : (
          <EmptyState title="No products yet"
            body={isOwner
              ? "Create your first product, or add demo data to preview the store with sample products."
              : "Create your first product to start selling."}
            actionHref="/admin/products/new" actionLabel="Add a product" />
        )
      ) : (
        <>
          {/* Mobile: card rows — every field and action reachable at 360px. */}
          <div className="grid gap-3 md:hidden">
            {rows.map((p) => (
              <MobileCard key={p.id}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={`/admin/products/${p.id}`} className="font-semibold hover:underline">{p.name}</Link>
                    <p className="truncate text-xs text-muted-foreground">
                      {p.sku}{p.isDemo ? " · demo" : ""}{p.source === "ecomate" ? " · EcoMate" : ""}
                      {p.categoryId ? ` · ${catName.get(p.categoryId) ?? ""}` : ""}
                    </p>
                  </div>
                  <p className="shrink-0 font-bold">{formatMoney(p.price, config.currency.symbol)}</p>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {statusBadge(p)}{stockBadge(p)}
                  <span className="ml-auto">{deleteAction(p)}</span>
                </div>
              </MobileCard>
            ))}
          </div>
          <div className="hidden overflow-x-auto rounded-xl border border-border md:block">
            <table className="w-full min-w-[640px] text-sm">
              <thead><tr className="border-b border-border bg-surface text-left">
                <th scope="col" className="p-3">Product</th><th scope="col" className="p-3">Category</th>
                <th scope="col" className="p-3">Price</th><th scope="col" className="p-3">Stock</th>
                <th scope="col" className="p-3">Status</th><th scope="col" className="p-3"><span className="sr-only">Actions</span></th>
              </tr></thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id} className="border-b border-border last:border-0">
                    <td className="p-3"><Link href={`/admin/products/${p.id}`} className="font-semibold hover:underline">{p.name}</Link>
                      <span className="block text-xs text-muted-foreground">{p.sku}{p.isDemo ? " · demo" : ""}{p.source === "ecomate" ? " · EcoMate" : ""}</span></td>
                    <td className="p-3">{p.categoryId ? catName.get(p.categoryId) ?? "—" : "—"}</td>
                    <td className="p-3">{formatMoney(p.price, config.currency.symbol)}</td>
                    <td className="p-3">{stockBadge(p)}</td>
                    <td className="p-3">{statusBadge(p)}</td>
                    <td className="p-3 text-right">{deleteAction(p)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <Pagination basePath="/admin/products" params={params} page={page} total={total} label="Product pages" />
    </div>
  );
}
