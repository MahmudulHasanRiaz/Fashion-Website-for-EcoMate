import { asc, count, desc, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { categories, coupons, products, reviews, sizeCharts } from "@/server/db/schema";
import { deleteCoupon, deleteSizeChart, moderateReview, saveCoupon, saveSizeChart } from "@/server/admin/actions";
import { ADMIN_PER_PAGE, clampPage, parsePage } from "@/lib/admin-list";
import { AdminAlert, AdminEmptyState, Badge, Card, ConfirmButton, Field, PageHeader, SavedBanner, SearchableSelect, checkboxCls, checkboxRowCls, filterBarCls, inputCls, selectCls, textareaCls, SubmitButton } from "@/components/admin/ui";
import { ClearFilters, MobileCard, Pagination, ResultsSummary, RowEditor } from "@/components/admin/list-ui";
import { MediaPicker } from "@/components/admin/MediaPicker";
export const dynamic = "force-dynamic";
export const metadata = { title: "Marketing" };

function CouponFields({ coupon }: { coupon?: typeof coupons.$inferSelect }) {
  return (
    <form action={saveCoupon} className="grid gap-3">
      {coupon && <input type="hidden" name="id" value={coupon.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Coupon code" required>
          <input autoComplete="off" name="code" required defaultValue={coupon?.code ?? ""}
            placeholder="EID10" className={`${inputCls} uppercase`} />
        </Field>
        <Field label="Type">
          <select name="type" defaultValue={coupon?.type ?? "percent"} className={selectCls}>
            <option value="percent">Percent (%)</option><option value="fixed">Fixed amount (৳)</option>
          </select>
        </Field>
        <Field label="Value" required hint="Percent coupons: 1–100. Fixed coupons: amount in taka.">
          <input name="value" type="number" required min="0.01" step="0.01" inputMode="decimal"
            defaultValue={coupon ? (coupon.type === "fixed" ? coupon.value / 100 : coupon.value) : ""}
            className={`${inputCls} tabular-nums`} />
        </Field>
        <Field label="Minimum subtotal (৳)">
          <input name="minSubtotal" type="number" min="0" step="0.01" inputMode="decimal"
            defaultValue={coupon && coupon.minSubtotal ? coupon.minSubtotal / 100 : ""} className={`${inputCls} tabular-nums`} />
        </Field>
        <Field label="Maximum discount (৳, optional)">
          <input name="maxDiscount" type="number" min="0" step="0.01" inputMode="decimal"
            defaultValue={coupon?.maxDiscount ? coupon.maxDiscount / 100 : ""} className={`${inputCls} tabular-nums`} />
        </Field>
        <Field label="Usage limit (optional)">
          <input name="usageLimit" type="number" min="1" step="1" inputMode="numeric"
            defaultValue={coupon?.usageLimit ?? ""} className={`${inputCls} tabular-nums`} />
        </Field>
        <Field label="Starts (optional)">
          <input name="startsAt" type="datetime-local"
            defaultValue={coupon?.startsAt ? new Date(coupon.startsAt).toISOString().slice(0, 16) : ""} className={`${inputCls} tabular-nums`} />
        </Field>
        <Field label="Ends (optional)">
          <input name="endsAt" type="datetime-local"
            defaultValue={coupon?.endsAt ? new Date(coupon.endsAt).toISOString().slice(0, 16) : ""} className={`${inputCls} tabular-nums`} />
        </Field>
      </div>
      <label className={checkboxRowCls}>
        <input type="checkbox" name="active" defaultChecked={coupon?.active ?? true} className={checkboxCls} /> Active
      </label>
      <div><SubmitButton admin>{coupon ? "Save coupon" : "Add coupon"}</SubmitButton></div>
    </form>
  );
}

export default async function MarketingPage({ searchParams }: {
  searchParams: Promise<{ saved?: string; error?: string; reviewStatus?: string; reviewPage?: string }>;
}) {
  const sp = await searchParams;
  const { saved, error, reviewStatus = "" } = sp;
  const db = getDb();
  const reviewWhere = reviewStatus ? eq(reviews.status, reviewStatus) : undefined;
  const [cps, reviewTotalRows, charts, cats, prods] = await Promise.all([
    db.select().from(coupons).orderBy(desc(coupons.createdAt)).limit(500),
    db.select({ c: count() }).from(reviews).where(reviewWhere),
    db.select().from(sizeCharts).orderBy(asc(sizeCharts.title)).limit(500),
    db.select().from(categories).orderBy(asc(categories.name)).limit(1000),
    // id+name only, no silent cap: the assignment select must reach every product.
    db.select({ id: products.id, name: products.name }).from(products).orderBy(asc(products.name)),
  ]);
  const reviewTotal = reviewTotalRows[0]?.c ?? 0;
  const reviewPage = clampPage(parsePage(sp.reviewPage), reviewTotal);
  const revs = await db.select().from(reviews).where(reviewWhere)
    .orderBy(desc(reviews.createdAt)).limit(ADMIN_PER_PAGE).offset((reviewPage - 1) * ADMIN_PER_PAGE);
  const prodName = new Map(prods.map((p) => [p.id, p.name]));
  const catName = new Map(cats.map((c) => [c.id, c.name]));
  const couponSummary = (c: typeof cps[number]) =>
    `${c.type === "percent" ? `${c.value}% off` : `৳${c.value / 100} off`}${c.minSubtotal ? ` · min ৳${c.minSubtotal / 100}` : ""}${c.maxDiscount ? ` · max ৳${c.maxDiscount / 100}` : ""} · used ${c.usedCount}${c.usageLimit ? `/${c.usageLimit}` : ""}${c.endsAt ? ` · ends ${new Date(c.endsAt).toLocaleDateString("en-GB")}` : ""}`;
  return (
    <div>
      <PageHeader title="Marketing" /><SavedBanner saved={saved} />
      {error && <AdminAlert tone="danger">{error}</AdminAlert>}
      <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Card title={`Coupons (${cps.length})`}>
          <div className="grid gap-2">
            {cps.map((c) => (
              <RowEditor key={c.id} title={c.code} meta={couponSummary(c)}
                badge={<Badge tone={c.active ? "success" : "neutral"}>{c.active ? "Active" : "Off"}</Badge>}
                actions={(
                  <form action={deleteCoupon}>
                    <input type="hidden" name="id" value={c.id} />
                    <ConfirmButton title={`Delete coupon ${c.code}?`}
                      body="Customers will no longer be able to use this code." />
                  </form>
                )}>
                <CouponFields coupon={c} />
              </RowEditor>
            ))}
            {cps.length === 0 && (
              <AdminEmptyState title="No coupons yet" body="Create a code like EID10 to run a promotion." />
            )}
            <div className="border-t border-border pt-4">
              <h3 className="mb-3 text-sm font-bold">Add coupon</h3>
              <CouponFields />
            </div>
          </div>
        </Card>
        <Card title="Reviews moderation">
          <form className={filterBarCls} role="search">
            <Field label="Status" className="min-w-0 flex-1">
              <select name="reviewStatus" defaultValue={reviewStatus} className={selectCls}>
                <option value="">All reviews</option><option value="pending">Pending</option>
                <option value="approved">Approved</option><option value="rejected">Rejected</option>
              </select>
            </Field>
            <SubmitButton admin variant="outline">Filter</SubmitButton>
            <ClearFilters href="/admin/marketing" active={Boolean(reviewStatus)} />
          </form>
          <div className="mb-2"><ResultsSummary page={reviewPage} total={reviewTotal} noun="reviews" /></div>
          {revs.length === 0 ? (
            <AdminEmptyState title={reviewStatus ? "No reviews with this status" : "No reviews yet"}
              body={reviewStatus ? "Clear the filter to see every review." : "Customer reviews will appear here for moderation."}
              actionHref={reviewStatus ? "/admin/marketing" : undefined}
              actionLabel={reviewStatus ? "Clear filter" : undefined} />
          ) : (
            <div className="grid gap-2">
              {revs.map((r) => (
                <MobileCard key={r.id} tone="plain">
                  <div className="flex items-center gap-2 text-sm">
                    <span className="min-w-0 flex-1 truncate font-semibold" title={r.authorName}>{r.authorName}</span>
                    <span className="shrink-0" aria-label={`${r.rating} out of 5 stars`}>{"★".repeat(r.rating)}{"☆".repeat(Math.max(0, 5 - r.rating))}</span>
                    <span className="shrink-0"><Badge tone={r.status === "approved" ? "success" : r.status === "rejected" ? "danger" : "warning"}>{r.status}</Badge></span>
                  </div>
                  <p className="mt-1 truncate text-xs text-muted-foreground">{prodName.get(r.productId) ?? "Product"} · <span className="tabular-nums">{r.createdAt.toLocaleDateString("en-GB")}</span></p>
                  {r.title && <p className="mt-1 truncate text-sm font-medium" title={r.title}>{r.title}</p>}
                  <p className="mt-1 text-sm break-words">{r.body}</p>
                  {r.status === "pending" && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <form action={moderateReview}>
                        <input type="hidden" name="id" value={r.id} />
                        <input type="hidden" name="decision" value="approved" />
                        <SubmitButton admin>Approve</SubmitButton>
                      </form>
                      <form action={moderateReview}>
                        <input type="hidden" name="id" value={r.id} />
                        <input type="hidden" name="decision" value="rejected" />
                        <ConfirmButton label="Reject" confirmLabel="Confirm reject"
                          title="Reject this review?" body="The review will not be shown on the product page." />
                      </form>
                    </div>
                  )}
                </MobileCard>
              ))}
            </div>
          )}
          <Pagination basePath="/admin/marketing" pageParam="reviewPage" params={{ reviewStatus }}
            page={reviewPage} total={reviewTotal} label="Review pages" />
        </Card>
        <Card title={`Size charts (${charts.length})`}>
          <div className="grid gap-2">
            {charts.map((c) => (
              <RowEditor key={c.id} title={c.title}
                meta={[
                  c.categoryId ? `Category: ${catName.get(c.categoryId) ?? "—"}` : null,
                  c.productId ? `Product: ${prodName.get(c.productId) ?? "—"}` : null,
                  !c.categoryId && !c.productId ? "Not assigned" : null,
                ].filter(Boolean).join(" · ")}
                actions={(
                  <form action={deleteSizeChart}>
                    <input type="hidden" name="id" value={c.id} />
                    <ConfirmButton title={`Delete “${c.title}”?`}
                      body="The chart is removed from every product and category using it." />
                  </form>
                )}>
                <SizeChartFields chart={c} cats={cats} prods={prods} />
              </RowEditor>
            ))}
            {charts.length === 0 && (
              <AdminEmptyState title="No size charts yet"
                body="Add a chart and assign it to a category or a single product." />
            )}
            <div className="border-t border-border pt-4">
              <h3 className="mb-3 text-sm font-bold">Add size chart</h3>
              <SizeChartFields cats={cats} prods={prods} />
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

function SizeChartFields({ chart, cats, prods }: {
  chart?: typeof sizeCharts.$inferSelect;
  cats: { id: string; name: string }[]; prods: { id: string; name: string }[];
}) {
  return (
    <form action={saveSizeChart} className="grid gap-3">
      {chart && <input type="hidden" name="id" value={chart.id} />}
      <Field label="Chart title" required>
        <input name="title" required defaultValue={chart?.title ?? ""}
          placeholder="e.g. Panjabi size chart" className={inputCls} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Assign to category" hint="Choose “Not assigned” to remove the assignment.">
          <SearchableSelect name="categoryId" defaultValue={chart?.categoryId ?? ""}
            options={cats.map((c) => ({ value: c.id, label: c.name }))} placeholder="Not assigned" />
        </Field>
        <Field label="Assign to product" hint="A product assignment wins over the category chart.">
          <SearchableSelect name="productId" defaultValue={chart?.productId ?? ""}
            options={prods.map((p) => ({ value: p.id, label: p.name }))} placeholder="Not assigned" />
        </Field>
      </div>
      <Field label="Rows" hint="One row per line, comma separated. First row is the header.">
        <textarea name="rows" rows={4} className={`${textareaCls} tabular-nums`}
          defaultValue={chart ? (chart.rows as string[][]).map((r) => r.join(", ")).join("\n") : ""}
          placeholder={"Size, Chest, Length\nM, 40, 28\nL, 42, 29"} />
      </Field>
      <MediaPicker name="image" label="Size chart image (optional)" defaultValue={chart?.image ?? ""}
        hint="Shown above the table on the product page." />
      <div><SubmitButton admin>{chart ? "Save size chart" : "Add size chart"}</SubmitButton></div>
    </form>
  );
}
