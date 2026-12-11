import Link from "next/link";
import { requireStaffPage } from "@/server/auth/session";
import { sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { REVENUE_EXCLUDED_STATUSES, reportWindows } from "@/commerce/report";
import { loadStoreConfig } from "@/server/settings/load";
import { formatMoney } from "@/lib/money";
import { Card, PageHeader, btnGhost } from "@/components/admin/ui";
export const dynamic = "force-dynamic";
export const metadata = { title: "Reports" };
export default async function ReportsPage() {
  await requireStaffPage("manager");
  const db = getDb(); const w = reportWindows();
  // SQL aggregation (was: load 30d orders + ALL order_items + ALL products
  // into JS). One revenue definition: excluded statuses never count.
  const excluded = sql.join(REVENUE_EXCLUDED_STATUSES.map((x) => sql`${x}`), sql`, `);
  const agg = async (since: Date) => {
    const [r] = await db.execute(sql`SELECT COUNT(*) AS c, COALESCE(SUM(total),0) AS s
      FROM orders WHERE created_at >= ${since} AND is_demo = 0 AND status NOT IN (${excluded})`);
    const row = (r as unknown as Record<string, unknown>[])[0] ?? {};
    return { orders: Number(row.c ?? 0), revenue: Number(row.s ?? 0) };
  };
  const [today, week, month, topRows, pendingRows, outRows, config] = await Promise.all([
    agg(w.today), agg(w.week), agg(w.month),
    db.execute(sql`SELECT oi.sku AS sku, MAX(oi.name) AS name, SUM(oi.qty) AS qty,
        SUM(oi.qty * oi.price) AS revenue
      FROM order_items oi JOIN orders o ON o.id = oi.order_id
      WHERE o.created_at >= ${w.month} AND o.is_demo = 0 AND o.status NOT IN (${excluded})
      GROUP BY oi.sku ORDER BY qty DESC LIMIT 5`),
    db.execute(sql`SELECT COUNT(*) AS c FROM orders WHERE status='pending' AND is_demo = 0`),
    db.execute(sql`SELECT COUNT(*) AS c FROM products WHERE status='published' AND in_stock=0`),
    loadStoreConfig(),
  ]);
  const top = ((topRows[0] as unknown as Record<string, unknown>[]) ?? []).map((r) => ({
    sku: String(r.sku), name: String(r.name), qty: Number(r.qty), revenue: Number(r.revenue),
  }));
  const pending = Number(((pendingRows[0] as unknown as Record<string, unknown>[])[0] ?? {}).c ?? 0);
  const out = Number(((outRows[0] as unknown as Record<string, unknown>[])[0] ?? {}).c ?? 0);
  const cards = [["Today", today], ["Last 7 days", week], ["Last 30 days", month]] as const;
  const m = (v: number) => formatMoney(v, config.currency.symbol);
  return <div><PageHeader title="Reports">
      <a href="/api/admin/export?type=products" className={`${btnGhost} flex-1 sm:flex-none`}>Products CSV</a>
      <a href="/api/admin/export?type=orders" className={`${btnGhost} flex-1 sm:flex-none`}>Orders CSV</a>
      <a href="/api/admin/export?type=customers" className={`${btnGhost} flex-1 sm:flex-none`}>Customers CSV</a>
    </PageHeader>
    <div className="grid gap-3 sm:grid-cols-3">
      {cards.map(([label, s]) => <Card key={label} title={label}>
        <p className="truncate text-xl font-bold tabular-nums sm:text-2xl">{m(s.revenue)}</p><p className="text-sm text-muted-foreground tabular-nums">{s.orders} orders</p></Card>)}
    </div>
    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      <Card title="Top products (30 days)">
        <div className="grid gap-2 text-sm">
          {top.map((p) => <div key={p.sku} className="flex items-center justify-between gap-3"><span className="min-w-0 truncate" title={p.name}>{p.name} <span className="text-muted-foreground tabular-nums">× {p.qty}</span></span><span className="shrink-0 font-semibold tabular-nums">{m(p.revenue)}</span></div>)}
          {top.length === 0 && <p className="text-muted-foreground">No sales in the last 30 days yet.</p>}
        </div>
      </Card>
      <Card title="Needs attention">
        <div className="grid gap-2 text-sm">
          <p><Link href="/admin/orders?status=pending" className="flex min-h-11 items-center justify-between gap-3 font-medium hover:underline">Pending orders <strong className="tabular-nums">{pending}</strong></Link></p>
          <p><Link href="/admin/products?stock=out&status=published" className="flex min-h-11 items-center justify-between gap-3 font-medium hover:underline">Published products out of stock <strong className="tabular-nums">{out}</strong></Link></p>
          <p className="text-muted-foreground">Detailed analytics live in EcoMate when connected.</p>
        </div>
      </Card>
    </div></div>;
}
