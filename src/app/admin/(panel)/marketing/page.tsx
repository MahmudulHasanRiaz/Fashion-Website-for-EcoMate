import { desc } from "drizzle-orm";
import { getDb } from "@/server/db";
import { categories, coupons, products, reviews, sizeCharts } from "@/server/db/schema";
import { deleteCoupon, deleteSizeChart, moderateReview, saveCoupon, saveSizeChart } from "@/server/admin/actions";
import { Card, ConfirmButton, PageHeader, SavedBanner, SearchableSelect, inputCls, SubmitButton } from "@/components/admin/ui";
export const dynamic = "force-dynamic";
export const metadata = { title: "Marketing" };
export default async function MarketingPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const { saved } = await searchParams; const db = getDb();
  const [cps, revs, charts, cats, prods] = await Promise.all([
    db.select().from(coupons).orderBy(desc(coupons.createdAt)),
    db.select().from(reviews).orderBy(desc(reviews.createdAt)).limit(50),
    db.select().from(sizeCharts), db.select().from(categories), db.select().from(products).limit(200),
  ]);
  const prodName = new Map(prods.map((p) => [p.id, p.name]));
  return <div><PageHeader title="Marketing" /><SavedBanner saved={saved} />
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Coupons">
        <div className="grid gap-3">
          {cps.map((c) => <form key={c.id} action={saveCoupon} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="id" value={c.id} />
            <input aria-label="Coupon code" autoComplete="off" name="code" defaultValue={c.code} className={`${inputCls} max-w-36`} />
            <select name="type" defaultValue={c.type} className={`${inputCls} max-w-28`}><option value="percent">Percent</option><option value="fixed">Fixed ৳</option></select>
            <input name="value" type="number" defaultValue={c.type === "fixed" ? c.value / 100 : c.value} className={`${inputCls} max-w-24`} />
            <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="active" defaultChecked={c.active} /> Active</label>
            <span className="text-xs text-muted-foreground">used {c.usedCount}</span>
            <SubmitButton admin variant="outline">Save</SubmitButton></form>)}
          {cps.map((c) => <form key={`d${c.id}`} action={deleteCoupon} className="flex items-center gap-2 text-sm">
            <input type="hidden" name="id" value={c.id} /><span className="min-w-32">{c.code}</span><ConfirmButton /></form>)}
          <form action={saveCoupon} className="flex flex-wrap gap-2 border-t border-border pt-3">
            <input aria-label="Coupon code" autoComplete="off" name="code" required placeholder="CODE" className={`${inputCls} max-w-36`} />
            <select name="type" className={`${inputCls} max-w-28`}><option value="percent">Percent</option><option value="fixed">Fixed ৳</option></select>
            <input aria-label="Value" name="value" type="number" required placeholder="Value" className={`${inputCls} max-w-24`} />
            <input aria-label="Min ৳" name="minSubtotal" type="number" placeholder="Min ৳" className={`${inputCls} max-w-24`} />
            <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="active" defaultChecked /> Active</label>
            <SubmitButton admin>Add coupon</SubmitButton>
          </form>
        </div>
      </Card>
      <Card title="Reviews moderation">
        <div className="grid gap-3 text-sm">
          {revs.map((r) => <div key={r.id} className="border-b border-border pb-3">
            <p><span className="font-semibold">{r.authorName}</span> · {"★".repeat(r.rating)} · <span className="capitalize">{r.status}</span></p>
            <p className="text-muted-foreground">{prodName.get(r.productId) ?? "Product"}</p>
            {r.title && <p className="font-medium">{r.title}</p>}<p>{r.body}</p>
            {r.status === "pending" && <form action={moderateReview} className="mt-2 flex gap-2">
              <input type="hidden" name="id" value={r.id} />
              <SubmitButton admin name="decision" value="approved">Approve</SubmitButton>
              <SubmitButton admin variant="outline" name="decision" value="rejected">Reject</SubmitButton></form>}
          </div>)}
          {revs.length === 0 && <p className="text-muted-foreground">No reviews yet.</p>}
        </div>
      </Card>
      <Card title="Size charts">
        <div className="grid gap-3">
          {charts.map((c) => <form key={c.id} action={saveSizeChart} className="grid gap-2 border-b border-border pb-3">
            <input type="hidden" name="id" value={c.id} />
            <input name="title" defaultValue={c.title} className={inputCls} />
            <textarea name="rows" rows={4} defaultValue={(c.rows as string[][]).map((r) => r.join(", ")).join("\n")} className={inputCls} />
            <div><SubmitButton admin variant="outline">Save</SubmitButton></div></form>)}
          {charts.map((c) => <form key={`d${c.id}`} action={deleteSizeChart} className="flex items-center gap-2 text-sm">
            <input type="hidden" name="id" value={c.id} /><span className="min-w-40">{c.title}</span><ConfirmButton /></form>)}
          <form action={saveSizeChart} className="grid gap-2 border-t border-border pt-3">
            <input aria-label="Chart title (e.g. Panjabi size chart)" name="title" required placeholder="Chart title (e.g. Panjabi size chart)" className={inputCls} />
            <div className="grid gap-2 sm:grid-cols-2">
              <SearchableSelect name="categoryId" options={cats.map((c) => ({ value: c.id, label: c.name }))} placeholder="Category (optional)" />
              <SearchableSelect name="productId" options={prods.map((p) => ({ value: p.id, label: p.name }))} placeholder="Product (optional)" />
            </div>
            <textarea name="rows" rows={4} placeholder={"Size, Chest, Length\nM, 40, 28\nL, 42, 29"} className={inputCls} />
            <p className="text-xs text-muted-foreground">One row per line, comma separated. First row is the header.</p>
            <SubmitButton admin>Add size chart</SubmitButton>
          </form>
        </div>
      </Card>
    </div></div>;
}
