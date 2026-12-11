import Link from "next/link";
import { requireStaffPage } from "@/server/auth/session";
import { desc, gte } from "drizzle-orm";
import { getDb } from "@/server/db";
import { orderItems, orders, products } from "@/server/db/schema";
import { isRevenueStatus, reportWindows, summariseOrders, topProducts } from "@/commerce/report";
import { loadStoreConfig } from "@/server/settings/load";
import { formatMoney } from "@/lib/money";
import { Card, PageHeader, btnGhost } from "@/components/admin/ui";
export const dynamic = "force-dynamic";
export const metadata = { title: "Reports" };
export default async function ReportsPage() {
  await requireStaffPage("manager");
  const db = getDb(); const w = reportWindows();
  const [rows, items, config, lowStock] = await Promise.all([
    db.select().from(orders).where(gte(orders.createdAt, w.month)).orderBy(desc(orders.createdAt)),
    db.select().from(orderItems), loadStoreConfig(),
    db.select().from(products),
  ]);
  const m = (v: number) => formatMoney(v, config.currency.symbol);
  const cards = [["Today", summariseOrders(rows, w.today)], ["Last 7 days", summariseOrders(rows, w.week)], ["Last 30 days", summariseOrders(rows, w.month)]] as const;
  const monthOrderIds = new Set(rows.filter((o) => isRevenueStatus(o.status)).map((o) => o.id));
  const top = topProducts(items.filter((i) => monthOrderIds.has(i.orderId)));
  const pending = rows.filter((o) => o.status === "pending").length;
  const out = lowStock.filter((p) => !p.inStock && p.status === "published").length;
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
