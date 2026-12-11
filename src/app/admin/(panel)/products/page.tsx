import Link from "next/link";
import { and, count, desc, eq, inArray, like, or } from "drizzle-orm";
import { getDb } from "@/server/db";
import { products, categories, media, variants } from "@/server/db/schema";
import { deleteProduct, duplicateProduct, setProductStatus } from "@/server/admin/actions";
import { requireStaff } from "@/server/auth/session";
export const metadata = { title: "Products" };
import { loadStoreConfig } from "@/server/settings/load";
import { formatMoney } from "@/lib/money";
import { ADMIN_PER_PAGE, clampPage, parsePage } from "@/lib/admin-list";
import { AdminAlert, AdminEmptyState, Badge, ConfirmButton, Field, PageHeader, SavedBanner, SearchableSelect, btnCls, filterBarCls, filterFieldCls, filterFieldSmCls, filterSearchCls, inputCls, selectCls, tableCls, tableWrapCls, tdCls, tdNumCls, thCls, thNumCls, trCls, SubmitButton } from "@/components/admin/ui";
import { ClearFilters, MobileCard, Pagination, ResultsSummary } from "@/components/admin/list-ui";
import { escapeLikePattern } from "@/lib/validate";

export const dynamic = "force-dynamic";
export default async function ProductsPage({ searchParams }: {
  searchParams: Promise<{ q?: string; status?: string; category?: string; stock?: string; page?: string; saved?: string; error?: string }>;
}) {
  const { q = "", status = "", category = "", stock = "", saved, error } = await searchParams;
  const requestedPage = parsePage((await searchParams).page);
  const db = getDb();
  // All filters combine (AND) — search no longer silently ignores status.
  const conds = [
    q ? or(like(products.name, `%${escapeLikePattern(q)}%`), like(products.sku, `%${escapeLikePattern(q)}%`)) : undefined,
    status ? eq(products.status, status) : undefined,
    category ? eq(products.categoryId, category) : undefined,
    stock === "in" ? eq(products.inStock, true) : stock === "out" ? eq(products.inStock, false) : undefined,
  ].filter(Boolean);
  const where = conds.length ? and(...conds) : undefined;
  const [totalRows, cats, config] = await Promise.all([
    db.select({ c: count() }).from(products).where(where),
    db.select().from(categories).limit(1000), loadStoreConfig(),
  ]);
  const total = totalRows[0]?.c ?? 0;
  const page = clampPage(requestedPage, total);
  const rows = await db.select().from(products).where(where)
    .orderBy(desc(products.createdAt)).limit(ADMIN_PER_PAGE).offset((page - 1) * ADMIN_PER_PAGE);
  const catName = new Map(cats.map((c) => [c.id, c.name]));
  // Thumbs + variant count + total stock for just this page of products.
  const thumbBy = new Map<string, string>();
  const variantStats = new Map<string, { count: number; stock: number }>();
  if (rows.length) {
    const ids = rows.map((r) => r.id);
    const [mediaRows, variantRows] = await Promise.all([
      db.select({ productId: media.productId, url: media.url }).from(media)
        .where(inArray(media.productId, ids)).orderBy(media.sortOrder),
      db.select({ productId: variants.productId, stockQty: variants.stockQty }).from(variants)
        .where(inArray(variants.productId, ids)),
    ]);
    for (const m of mediaRows) if (m.productId && !thumbBy.has(m.productId)) thumbBy.set(m.productId, m.url);
    for (const v of variantRows) {
      const s = variantStats.get(v.productId) ?? { count: 0, stock: 0 };
      s.count += 1; s.stock += v.stockQty; variantStats.set(v.productId, s);
    }
  }
  const thumb = (p: typeof rows[number], cls: string) => thumbBy.get(p.id)
    ? <img src={thumbBy.get(p.id)} alt="" loading="lazy" className={`${cls} shrink-0 rounded-md border border-border object-cover`} />
    : <span aria-hidden className={`${cls} grid shrink-0 place-items-center rounded-md border border-border bg-surface text-xs font-bold text-muted-foreground`}>{p.name.trim().slice(0, 1).toUpperCase() || "·"}</span>;
  const variantLabel = (p: typeof rows[number]) => {
    const s = variantStats.get(p.id);
    return s ? `${s.count} variant${s.count === 1 ? "" : "s"} · ${s.stock} in stock` : "No variants";
  };
  await requireStaff().catch(() => null);
  const filtersActive = Boolean(q || status || category || stock);
  const params = { q, status, category, stock };
  const stockBadge = (p: typeof rows[number]) => {
    const stock = variantStats.get(p.id)?.stock;
    return p.inStock
      ? <Badge tone="success">In stock{stock !== undefined ? ` · ${stock}` : ""}</Badge>
      : <Badge tone="danger">Out of stock</Badge>;
  };
  const statusBadge = (p: typeof rows[number]) => (
    <Badge tone={p.status === "published" ? "success" : "neutral"}>{p.status}</Badge>
  );
  const actCls = "inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-md border border-border-strong px-3 text-xs font-semibold hover:bg-surface";
  const rowActions = (p: typeof rows[number]) => (
    <span className="flex flex-wrap items-center gap-1.5 md:justify-end">
      <Link href={`/admin/products/${p.id}`} className={actCls}>{p.source === "ecomate" ? "View" : "Edit"}</Link>
      <form action={duplicateProduct}><input type="hidden" name="id" value={p.id} />
        <button type="submit" className={actCls}>Duplicate</button></form>
      {p.source === "ecomate"
        ? <span className="text-xs text-muted-foreground" title="Synced from EcoMate — manage it there">EcoMate managed</span>
        : <>
          <form action={setProductStatus}><input type="hidden" name="id" value={p.id} />
            <input type="hidden" name="status" value={p.status === "archived" ? "draft" : "archived"} />
            <button type="submit" className={actCls}>{p.status === "archived" ? "Unarchive" : "Archive"}</button></form>
          <form action={deleteProduct}><input type="hidden" name="id" value={p.id} />
            <ConfirmButton title={`Delete “${p.name}”?`} body="The product and its variants are removed from the store. This cannot be undone." /></form>
        </>}
    </span>
  );
  return (
    <div>
      <PageHeader title="Products">
        {/* Actions wrap as whole buttons below the title on narrow screens:
            never squeezed, never label-wrapped mid-button. */}
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 [&>*]:shrink-0 [&_button]:whitespace-nowrap">
          <Link href="/admin/products/new" className={`${btnCls} shrink-0 whitespace-nowrap`}>New product</Link>
        </div>
      </PageHeader>
      <SavedBanner saved={saved} />
      {error === "price-needed" && (
        <AdminAlert tone="danger">
          Product saved as draft: a published product needs a price above {config.currency.symbol}0. Set a price, then publish.
        </AdminAlert>
      )}
      {error === "synced-readonly" && (
        <AdminAlert tone="warning">
          This product is synced from EcoMate and is managed there. It stays sellable in this store.
        </AdminAlert>
      )}
      <form className={filterBarCls} role="search">
        <Field label="Search" className={filterSearchCls}>
          <input autoComplete="off" name="q" defaultValue={q} placeholder="Name or SKU" className={inputCls} />
        </Field>
        <SubmitButton admin variant="outline">Filter</SubmitButton>
        <Field label="Status" className={filterFieldSmCls}>
          <select name="status" defaultValue={status} className={selectCls}>
            <option value="">All status</option><option value="published">Published</option><option value="draft">Draft</option><option value="archived">Archived</option>
          </select>
        </Field>
        <Field label="Category" className={filterFieldCls}>
          <SearchableSelect name="category" defaultValue={category} placeholder="All categories"
            options={cats.map((c) => ({ value: c.id, label: c.name }))} />
        </Field>
        <Field label="Stock" className={filterFieldSmCls}>
          <select name="stock" defaultValue={stock} className={selectCls}>
            <option value="">All stock</option><option value="in">In stock</option><option value="out">Out of stock</option>
          </select>
        </Field>
      </form>
      <div className="mb-2 flex items-center justify-between gap-2">
        <ResultsSummary page={page} total={total} noun="products" />
        <ClearFilters href="/admin/products" active={filtersActive} />
      </div>
      {rows.length === 0 ? (
        filtersActive ? (
          <AdminEmptyState title="No products match these filters"
            body="Try a different search, or clear the filters to see every product."
            actionHref="/admin/products" actionLabel="Clear filters" />
        ) : (
          <AdminEmptyState title="No products yet"
            body="Create your first product to start selling. Demo data lives in Settings → Data."
            actionHref="/admin/products/new" actionLabel="Add a product" />
        )
      ) : (
        <>
          {/* Mobile: card rows — every field and action reachable at 360px. */}
          <div className="grid gap-2 md:hidden">
            {rows.map((p) => (
              <MobileCard key={p.id}>
                <div className="flex items-start gap-3">
                  {thumb(p, "h-14 w-11")}
                  <div className="min-w-0 flex-1">
                    <Link href={`/admin/products/${p.id}`} className="block truncate font-semibold hover:underline" title={p.name}>{p.name}</Link>
                    <p className="truncate text-xs text-muted-foreground">
                      {p.sku}{p.isDemo ? " · demo" : ""}{p.source === "ecomate" ? " · EcoMate" : ""}
                      {p.categoryId ? ` · ${catName.get(p.categoryId) ?? ""}` : ""} · {variantLabel(p)}
                    </p>
                  </div>
                  <p className="shrink-0 font-bold tabular-nums">{formatMoney(p.price, config.currency.symbol)}</p>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {statusBadge(p)}{stockBadge(p)}
                </div>
                <div className="mt-2.5 border-t border-border pt-2.5">{rowActions(p)}</div>
              </MobileCard>
            ))}
          </div>
          <div className={tableWrapCls}>
            <table className={tableCls}>
              <colgroup><col /><col className="w-[18%]" /><col className="w-[13%]" /><col className="w-[13%]" /><col className="w-[12%]" /><col className="w-80" /></colgroup>
              <thead><tr className="border-b border-border bg-surface">
                <th scope="col" className={thCls}>Product</th><th scope="col" className={thCls}>Category</th>
                <th scope="col" className={thNumCls}>Price</th><th scope="col" className={thCls}>Stock</th>
                <th scope="col" className={thCls}>Status</th><th scope="col" className={thCls}><span className="sr-only">Actions</span></th>
              </tr></thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id} className={trCls}>
                    <td className={tdCls}><span className="flex items-center gap-2.5">{thumb(p, "h-11 w-9")}<span className="min-w-0">
                      <Link href={`/admin/products/${p.id}`} className="block truncate font-semibold hover:underline" title={p.name}>{p.name}</Link>
                      <span className="block truncate text-xs text-muted-foreground">{p.sku}{p.isDemo ? " · demo" : ""}{p.source === "ecomate" ? " · EcoMate" : ""} · {variantLabel(p)}</span>
                    </span></span></td>
                    <td className={`${tdCls} truncate`}>{p.categoryId ? catName.get(p.categoryId) ?? "—" : "—"}</td>
                    <td className={`${tdNumCls} font-semibold`}>{formatMoney(p.price, config.currency.symbol)}</td>
                    <td className={tdCls}>{stockBadge(p)}</td>
                    <td className={tdCls}>{statusBadge(p)}</td>
                    <td className={`${tdCls} text-right`}>{rowActions(p)}</td>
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
