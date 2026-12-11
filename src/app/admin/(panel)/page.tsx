import { sql } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/server/db";
import { loadStoreConfig } from "@/server/settings/load";
import { formatMoney } from "@/lib/money";
export const dynamic = "force-dynamic";
export default async function AdminDashboard() {
  const config = await loadStoreConfig();
  let todayOrders = 0, todayRevenue = 0, pending = 0, products = 0, pendingReviews = 0, pendingPayments = 0, outOfStock = 0;
  if (isDbConfigured()) {
    const db = getDb();
    const pick = (r: unknown) => (r as Record<string, unknown>[])[0] ?? {};
    const [a] = await db.execute(sql`SELECT COUNT(*) AS c, COALESCE(SUM(total),0) AS s FROM orders WHERE DATE(created_at) = CURDATE() AND status NOT IN ('cancelled','returned')`);
    const [b] = await db.execute(sql`SELECT COUNT(*) AS c FROM orders WHERE status = 'pending'`);
    const [c] = await db.execute(sql`SELECT COUNT(*) AS c FROM products WHERE status='published'`);
    const [d] = await db.execute(sql`SELECT COUNT(*) AS c FROM reviews WHERE status='pending'`);
    const [e] = await db.execute(sql`SELECT COUNT(*) AS c FROM orders WHERE payment_status='pending_verification'`);
    const [f] = await db.execute(sql`SELECT COUNT(*) AS c FROM products WHERE status='published' AND in_stock=0`);
    todayOrders = Number(pick(a).c ?? 0); todayRevenue = Number(pick(a).s ?? 0);
    pending = Number(pick(b).c ?? 0); products = Number(pick(c).c ?? 0);
    pendingReviews = Number(pick(d).c ?? 0); pendingPayments = Number(pick(e).c ?? 0); outOfStock = Number(pick(f).c ?? 0);
  }
  const cards: [string, string][] = [
    ["Today orders", String(todayOrders)], ["Today revenue", formatMoney(todayRevenue, config.currency.symbol)],
    ["Pending orders", String(pending)], ["Published products", String(products)],
    ["Payments to verify", String(pendingPayments)], ["Reviews to moderate", String(pendingReviews)],
    ["Out of stock", String(outOfStock)],
    ["EcoMate", config.ecomateConnected ? "Connected" : "Standalone"],
  ];
  return (
    <div>
      <h1 className="text-2xl font-bold">Dashboard</h1>
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map(([label, value]) => (
          <div key={label} className="rounded-xl border border-border p-4">
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="mt-1 text-2xl font-bold">{value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
