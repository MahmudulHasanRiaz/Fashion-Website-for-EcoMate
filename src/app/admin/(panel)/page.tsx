import { sql } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/server/db";
import { loadStoreConfig } from "@/server/settings/load";
import Link from "next/link";
import { formatMoney } from "@/lib/money";
import { DemoBanner, DemoDataButton } from "@/components/admin/DemoDataButton";
import { requireStaff } from "@/server/auth/session";
export const metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";
export default async function AdminDashboard({ searchParams }: { searchParams: Promise<{ demo?: string }> }) {
  const { demo } = await searchParams;
  const config = await loadStoreConfig();
  let todayOrders = 0, todayRevenue = 0, pending = 0, products = 0, totalProducts = 0, demoProducts = 0, pendingReviews = 0, pendingPayments = 0, outOfStock = 0;
  if (isDbConfigured()) {
    const db = getDb();
    const pick = (r: unknown) => (r as Record<string, unknown>[])[0] ?? {};
    const [a] = await db.execute(sql`SELECT COUNT(*) AS c, COALESCE(SUM(total),0) AS s FROM orders WHERE DATE(created_at) = CURDATE() AND status NOT IN ('cancelled','returned')`);
    const [b] = await db.execute(sql`SELECT COUNT(*) AS c FROM orders WHERE status = 'pending'`);
    const [c] = await db.execute(sql`SELECT COUNT(*) AS c FROM products WHERE status='published'`);
    const [d] = await db.execute(sql`SELECT COUNT(*) AS c FROM reviews WHERE status='pending'`);
    const [e] = await db.execute(sql`SELECT COUNT(*) AS c FROM orders WHERE payment_status='pending_verification'`);
    const [f] = await db.execute(sql`SELECT COUNT(*) AS c FROM products WHERE status='published' AND in_stock=0`);
    const [g] = await db.execute(sql`SELECT COUNT(*) AS c, COALESCE(SUM(is_demo),0) AS d FROM products`);
    todayOrders = Number(pick(a).c ?? 0); todayRevenue = Number(pick(a).s ?? 0);
    pending = Number(pick(b).c ?? 0); products = Number(pick(c).c ?? 0);
    pendingReviews = Number(pick(d).c ?? 0); pendingPayments = Number(pick(e).c ?? 0); outOfStock = Number(pick(f).c ?? 0);
    totalProducts = Number(pick(g).c ?? 0); demoProducts = Number(pick(g).d ?? 0);
  }
  const cards: [string, string][] = [
    ["Today orders", String(todayOrders)], ["Today revenue", formatMoney(todayRevenue, config.currency.symbol)],
    ["Pending orders", String(pending)], ["Published products", String(products)],
    ["Payments to verify", String(pendingPayments)], ["Reviews to moderate", String(pendingReviews)],
    ["Out of stock", String(outOfStock)],
    ["EcoMate", config.ecomateConnected ? "Connected" : "Standalone"],
  ];
  const staff = await requireStaff().catch(() => null);
  const isOwner = (staff as { role?: string } | null)?.role === "owner";
  return (
    <div>
      <h1 className="text-2xl font-bold">Dashboard</h1>
      <div className="mt-4"><DemoBanner demo={demo} /></div>
      {totalProducts === 0 && (
        <section className="mb-5 rounded-xl border border-border bg-surface p-5">
          <h2 className="font-bold">Your store has no products yet</h2>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            Add your first product, or add demo data to see the store working with sample
            categories and products. Demo data never overwrites your own data and can be
            removed in one click.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Link href="/admin/products/new" className="inline-flex min-h-11 items-center rounded-md bg-brand px-4 py-2 text-sm font-semibold text-brand-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
              Add a product
            </Link>
            {isOwner && <DemoDataButton returnTo="/admin" />}
          </div>
        </section>
      )}
      {totalProducts > 0 && demoProducts === 0 && isOwner && (
        <div className="mb-5"><DemoDataButton returnTo="/admin" /></div>
      )}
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
