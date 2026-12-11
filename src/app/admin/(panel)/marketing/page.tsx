import { asc, count, desc, eq, like } from "drizzle-orm";
import { requireStaff } from "@/server/auth/session";
import { canAccessAdminSection } from "@/lib/admin-list";
import { dhakaDateTimeLocal, formatDhakaDate } from "@/lib/date";
import { getDb } from "@/server/db";
import { categories, coupons, products, reviews, sizeCharts } from "@/server/db/schema";
import { deleteCoupon, deleteSizeChart, moderateReview, saveCoupon, saveSizeChart } from "@/server/admin/actions";
import { ADMIN_PER_PAGE, clampPage, parsePage } from "@/lib/admin-list";
import { AdminAlert, AdminEmptyState, Badge, Card, ConfirmButton, Field, PageHeader, SavedBanner, SearchableSelect, checkboxCls, checkboxRowCls, filterBarCls, inputCls, selectCls, textareaCls, SubmitButton } from "@/components/admin/ui";
import { AddAtTop, ClearFilters, ForbiddenState, ListSearch, MobileCard, Pagination, ResultsSummary, RowEditor } from "@/components/admin/list-ui";
import { MediaPicker } from "@/components/admin/MediaPicker";
import { loadStoreConfig } from "@/server/settings/load";
export const dynamic = "force-dynamic";
export const metadata = { title: "Marketing" };

function CouponFields({ coupon, currencySymbol }: { coupon?: typeof coupons.$inferSelect; currencySymbol: string }) {
  return (
    <form action={saveCoupon} className="grid min-w-0 gap-3 [&>*]:min-w-0">
      {coupon && <input type="hidden" name="id" value={coupon.id} />}
      <div className="grid min-w-0 gap-3 [&>*]:min-w-0 sm:grid-cols-2">
        <Field label="Coupon code" required>
          <input autoComplete="off" name="code" required defaultValue={coupon?.code ?? ""}
            placeholder="EID10" className={`${inputCls} uppercase`} />
        </Field>
        <Field label="Type">
          <select name="type" defaultValue={coupon?.type ?? "percent"} className={selectCls}>
            <option value="percent">Percent (%)</option><option value="fixed">Fixed amount ({currencySymbol})</option>
          </select>
        </Field>
        <Field label="Value" required hint="Percent coupons: 1–100. Fixed coupons: amount in taka.">
          <input name="value" type="number" required min="0.01" step="0.01" max="1000000" inputMode="decimal"
            defaultValue={coupon ? (coupon.type === "fixed" ? coupon.value / 100 : coupon.value) : ""}
            className={`${inputCls} tabular-nums`} />
        </Field>
        <Field label={`Minimum subtotal (${currencySymbol})`}>
          <input name="minSubtotal" type="number" min="0" step="0.01" max="1000000" inputMode="decimal"
            defaultValue={coupon && coupon.minSubtotal ? coupon.minSubtotal / 100 : ""} className={`${inputCls} tabular-nums`} />
        </Field>
        <Field label={`Maximum discount (${currencySymbol}, optional)`}>
          <input name="maxDiscount" type="number" min="0" step="0.01" max="1000000" inputMode="decimal"
            defaultValue={coupon?.maxDiscount ? coupon.maxDiscount / 100 : ""} className={`${inputCls} tabular-nums`} />
        </Field>
        <Field label="Usage limit (optional)">
          <input name="usageLimit" type="number" min="1" step="1" inputMode="numeric"
            defaultValue={coupon?.usageLimit ?? ""} className={`${inputCls} tabular-nums`} />
        </Field>
        <Field label="Starts (optional)">
          <input name="startsAt" type="datetime-local"
            defaultValue={coupon?.startsAt ? dhakaDateTimeLocal(coupon.startsAt) : ""} className={`${inputCls} tabular-nums`} />
        </Field>
        <Field label="Ends (optional)">
          <input name="endsAt" type="datetime-local"
            defaultValue={coupon?.endsAt ? dhakaDateTimeLocal(coupon.endsAt) : ""} className={`${inputCls} tabular-nums`} />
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
  searchParams: Promise<{ saved?: string; error?: string; q?: string; couponPage?: string; chartPage?: string; reviewStatus?: string; reviewPage?: string }>;
}) {
  // Staff may moderate reviews only (role matrix); coupons/size charts are
  // manager+. Staff never see forms whose submit would bounce them.
  const staff = await requireStaff().catch(() => null);
  if (!staff) return <ForbiddenState section="Marketing" requiredRole="staff" />;
  const canManage = canAccessAdminSection((staff as { role?: string }).role, "manager");
  const sp = await searchParams;
  const { saved, error, reviewStatus = "" } = sp;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const likeQ = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const db = getDb();
  const reviewWhere = reviewStatus ? eq(reviews.status, reviewStatus) : undefined;
  const couponWhere = q ? like(coupons.code, likeQ) : undefined;
  const chartWhere = q ? like(sizeCharts.title, likeQ) : undefined;
  const [couponTotalRows, reviewTotalRows, chartTotalRows, cats, prods, config] = await Promise.all([
    db.select({ c: count() }).from(coupons).where(couponWhere),
    db.select({ c: count() }).from(reviews).where(reviewWhere),
    db.select({ c: count() }).from(sizeCharts).where(chartWhere),
    db.select({ id: categories.id, name: categories.name }).from(categories).orderBy(asc(categories.name)),
    // id+name only, no silent cap: the assignment select must reach every product.
    db.select({ id: products.id, name: products.name }).from(products).orderBy(asc(products.name)), loadStoreConfig(),
  ]);
  const couponTotal = couponTotalRows[0]?.c ?? 0;
  const chartTotal = chartTotalRows[0]?.c ?? 0;
  const reviewTotal = reviewTotalRows[0]?.c ?? 0;
  const couponPage = clampPage(parsePage(sp.couponPage), couponTotal);
  const chartPage = clampPage(parsePage(sp.chartPage), chartTotal);
  const reviewPage = clampPage(parsePage(sp.reviewPage), reviewTotal);
  const [cps, charts, revs] = await Promise.all([
    db.select().from(coupons).where(couponWhere).orderBy(desc(coupons.createdAt))
      .limit(ADMIN_PER_PAGE).offset((couponPage - 1) * ADMIN_PER_PAGE),
    db.select().from(sizeCharts).where(chartWhere).orderBy(asc(sizeCharts.title))
      .limit(ADMIN_PER_PAGE).offset((chartPage - 1) * ADMIN_PER_PAGE),
    db.select().from(reviews).where(reviewWhere)
      .orderBy(desc(reviews.createdAt)).limit(ADMIN_PER_PAGE).offset((reviewPage - 1) * ADMIN_PER_PAGE),
  ]);
  const prodName = new Map(prods.map((p) => [p.id, p.name]));
  const catName = new Map(cats.map((c) => [c.id, c.name]));
  const pageParams = {
    q, reviewStatus,
    couponPage: couponPage > 1 ? String(couponPage) : "",
    chartPage: chartPage > 1 ? String(chartPage) : "",
    reviewPage: reviewPage > 1 ? String(reviewPage) : "",
  };
  const couponSummary = (c: typeof cps[number]) =>
    `${c.type === "percent" ? `${c.value}% off` : `${config.currency.symbol}${c.value / 100} off`}${c.minSubtotal ? ` · min ${config.currency.symbol}${c.minSubtotal / 100}` : ""}${c.maxDiscount ? ` · max ${config.currency.symbol}${c.maxDiscount / 100}` : ""} · used ${c.usedCount}${c.usageLimit ? `/${c.usageLimit}` : ""}${c.endsAt ? ` · ends ${formatDhakaDate(c.endsAt)}` : ""}`;
  return (
    <div>
      <PageHeader title="Marketing" /><SavedBanner saved={saved} />
      {error && <AdminAlert tone="danger">{error}</AdminAlert>}
      {canManage && (
        <ListSearch action="/admin/marketing" q={q} className="mb-4" hidden={{ reviewStatus }}
          placeholder="Search coupon code or size chart" label="Search coupons and size charts" />
      )}
      <div className={`grid grid-cols-1 items-start gap-4 [&>*]:min-w-0 ${canManage ? "lg:grid-cols-2 xl:grid-cols-3" : "mx-auto max-w-2xl"}`}>
        {canManage && (
        <Card title={`Coupons (${couponTotal})`}>
          <div className="grid min-w-0 gap-3 [&>*]:min-w-0">
            <AddAtTop label="Add coupon" defaultOpen={couponTotal === 0 && !q}>
              <CouponFields currencySymbol={config.currency.symbol} />
            </AddAtTop>
            <ResultsSummary page={couponPage} total={couponTotal} noun="coupons" />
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
                <CouponFields coupon={c} currencySymbol={config.currency.symbol} />
              </RowEditor>
            ))}
            {cps.length === 0 && (
              q
                ? <AdminEmptyState title={`No coupons match “${q}”`} body="Try a different search."
                    actionHref="/admin/marketing" actionLabel="Clear search" />
                : <AdminEmptyState title="No coupons yet" body="Create a code like EID10 to run a promotion." />
            )}
            <Pagination basePath="/admin/marketing" pageParam="couponPage"
              params={{ ...pageParams, couponPage: "" }}
              page={couponPage} total={couponTotal} label="Coupon pages" />
          </div>
        </Card>
        )}
        <Card title="Reviews moderation">
          <form className={filterBarCls} role="search">
            {q && <input type="hidden" name="q" value={q} />}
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
            <div className="grid min-w-0 gap-2 [&>*]:min-w-0">
              {revs.map((r) => (
                <MobileCard key={r.id} tone="plain">
                  <div className="flex items-center gap-2 text-sm">
                    <span className="min-w-0 flex-1 truncate font-semibold" title={r.authorName}>{r.authorName}</span>
                    <span className="shrink-0" aria-label={`${r.rating} out of 5 stars`}>{"★".repeat(r.rating)}{"☆".repeat(Math.max(0, 5 - r.rating))}</span>
                    <span className="shrink-0"><Badge tone={r.status === "approved" ? "success" : r.status === "rejected" ? "danger" : "warning"}>{r.status}</Badge></span>
                  </div>
                  <p className="mt-1 truncate text-xs text-muted-foreground">{prodName.get(r.productId) ?? "Product"} · <span className="tabular-nums">{formatDhakaDate(r.createdAt)}</span></p>
                  {r.title && <p className="mt-1 truncate text-sm font-medium" title={r.title}>{r.title}</p>}
                  <p className="mt-1 text-sm [overflow-wrap:anywhere]">{r.body}</p>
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
          <Pagination basePath="/admin/marketing" pageParam="reviewPage" params={{ ...pageParams, reviewPage: "" }}
            page={reviewPage} total={reviewTotal} label="Review pages" />
        </Card>
        {canManage && (
        <Card title={`Size charts (${chartTotal})`}>
          <div className="grid min-w-0 gap-3 [&>*]:min-w-0">
            <AddAtTop label="Add size chart" defaultOpen={chartTotal === 0 && !q}>
              <SizeChartFields cats={cats} prods={prods} />
            </AddAtTop>
            <ResultsSummary page={chartPage} total={chartTotal} noun="size charts" />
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
              q
                ? <AdminEmptyState title={`No size charts match “${q}”`} body="Try a different search."
                    actionHref="/admin/marketing" actionLabel="Clear search" />
                : <AdminEmptyState title="No size charts yet"
                    body="Add a chart and assign it to a category or a single product." />
            )}
            <Pagination basePath="/admin/marketing" pageParam="chartPage"
              params={{ ...pageParams, chartPage: "" }}
              page={chartPage} total={chartTotal} label="Size chart pages" />
          </div>
        </Card>
        )}
      </div>
    </div>
  );
}

function SizeChartFields({ chart, cats, prods }: {
  chart?: typeof sizeCharts.$inferSelect;
  cats: { id: string; name: string }[]; prods: { id: string; name: string }[];
}) {
  return (
    <form action={saveSizeChart} className="grid min-w-0 gap-3 [&>*]:min-w-0">
      {chart && <input type="hidden" name="id" value={chart.id} />}
      <Field label="Chart title" required>
        <input name="title" required defaultValue={chart?.title ?? ""}
          placeholder="e.g. Panjabi size chart" className={inputCls} />
      </Field>
      <div className="grid min-w-0 gap-3 [&>*]:min-w-0 sm:grid-cols-2">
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
