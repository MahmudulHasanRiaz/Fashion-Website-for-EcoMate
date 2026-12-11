import { desc, sql } from "drizzle-orm";
import { CheckCircle2, Circle } from "lucide-react";
import { getDb, isDbConfigured } from "@/server/db";
import { cmsPages, manualGateways, orders, products } from "@/server/db/schema";
import { loadStoreConfig } from "@/server/settings/load";
import Link from "next/link";
import { formatMoney } from "@/lib/money";
import { onboardingSteps } from "@/lib/admin-list";
import { LEGAL_SLUGS } from "@/features/content/legal-pages";
import { ORDER_STATUS_LABELS } from "@/commerce/order-status";
import { dhakaDayStart, REVENUE_EXCLUDED_STATUSES } from "@/commerce/report";
import { DemoBanner, DemoDataButton } from "@/components/admin/DemoDataButton";
import { requireStaff } from "@/server/auth/session";
import { AdminAlert, Badge, Card, PageHeader, adminButtonClasses } from "@/components/admin/ui";
import { headers } from "next/headers";
import { TRUST_PROXY_WARNING, forwardedHeadersUntrusted } from "@/server/rate-limit";
import { APP_VERSION } from "@/server/version";
export const metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";
export default async function AdminDashboard({ searchParams }: { searchParams: Promise<{ demo?: string }> }) {
  const { demo } = await searchParams;
  const config = await loadStoreConfig();
  let todayOrders = 0, todayRevenue = 0, pending = 0, published = 0, totalProducts = 0, demoProducts = 0, pendingReviews = 0, pendingPayments = 0, outOfStock = 0;
  let legalReady = false, gatewayCount = 0;
  let recentOrders: (typeof orders.$inferSelect)[] = [];
  let recentProducts: (typeof products.$inferSelect)[] = [];
  if (isDbConfigured()) {
    const db = getDb();
    const pick = (r: unknown) => (r as Record<string, unknown>[])[0] ?? {};
    const [a] = await db.execute(sql`SELECT COUNT(*) AS c, COALESCE(SUM(total),0) AS s FROM orders
      WHERE created_at >= ${dhakaDayStart()} AND status NOT IN (${sql.join(REVENUE_EXCLUDED_STATUSES.map((x) => sql`${x}`), sql`, `)})`);
    const [b] = await db.execute(sql`SELECT COUNT(*) AS c FROM orders WHERE status = 'pending'`);
    const [c] = await db.execute(sql`SELECT COUNT(*) AS c FROM products WHERE status='published'`);
    const [d] = await db.execute(sql`SELECT COUNT(*) AS c FROM reviews WHERE status='pending'`);
    const [e] = await db.execute(sql`SELECT COUNT(*) AS c FROM orders WHERE payment_status='pending_verification'`);
    const [f] = await db.execute(sql`SELECT COUNT(*) AS c FROM products WHERE status='published' AND in_stock=0`);
    const [g] = await db.execute(sql`SELECT COUNT(*) AS c, COALESCE(SUM(is_demo),0) AS d FROM products`);
    todayOrders = Number(pick(a).c ?? 0); todayRevenue = Number(pick(a).s ?? 0);
    pending = Number(pick(b).c ?? 0); published = Number(pick(c).c ?? 0);
    pendingReviews = Number(pick(d).c ?? 0); pendingPayments = Number(pick(e).c ?? 0); outOfStock = Number(pick(f).c ?? 0);
    totalProducts = Number(pick(g).c ?? 0); demoProducts = Number(pick(g).d ?? 0);
    const [pages, gateways, ro, rp] = await Promise.all([
      db.select({ slug: cmsPages.slug }).from(cmsPages),
      db.select({ id: manualGateways.id }).from(manualGateways),
      db.select().from(orders).orderBy(desc(orders.createdAt)).limit(5),
      db.select().from(products).orderBy(desc(products.createdAt)).limit(5),
    ]);
    legalReady = [...LEGAL_SLUGS].every((slug) => pages.some((p) => p.slug === slug));
    gatewayCount = gateways.length;
    recentOrders = ro; recentProducts = rp;
  }
  const staff = await requireStaff().catch(() => null);
  const reqHeaders = await headers().catch(() => null);
  const proxyWarning = reqHeaders
    ? forwardedHeadersUntrusted({ headers: reqHeaders } as Request) : false;
  const ownerNeeds2fa = (staff as { role?: string } | null)?.role === "owner" &&
    !(staff as { twoFactorEnabled?: boolean } | null)?.twoFactorEnabled;
  const isOwner = (staff as { role?: string } | null)?.role === "owner";
  const deliveryConfigured = config.shipping.defaultCharge > 0
    || Object.keys(config.shipping.districtCharges).length > 0
    || (config.shipping.options?.length ?? 0) > 0;
  const steps = onboardingSteps({
    hasProduct: totalProducts > 0,
    deliveryConfigured,
    paymentConfigured: config.codEnabled || gatewayCount > 0,
    ecomateConnected: config.ecomateConnected,
    legalPagesReady: legalReady,
  });
  const doneCount = steps.filter((s) => s.done).length;
  const cards: { label: string; value: string; href: string; attention?: boolean }[] = [
    { label: "Today orders", value: String(todayOrders), href: "/admin/orders" },
    { label: "Today revenue", value: formatMoney(todayRevenue, config.currency.symbol), href: "/admin/reports" },
    { label: "Pending orders", value: String(pending), href: "/admin/orders?status=pending", attention: pending > 0 },
    { label: "Published products", value: String(published), href: "/admin/products?status=published" },
    { label: "Payments to verify", value: String(pendingPayments), href: "/admin/orders?payment=pending_verification", attention: pendingPayments > 0 },
    { label: "Reviews to moderate", value: String(pendingReviews), href: "/admin/marketing?reviewStatus=pending", attention: pendingReviews > 0 },
    { label: "Out of stock", value: String(outOfStock), href: "/admin/products?stock=out&status=published", attention: outOfStock > 0 },
    { label: "EcoMate", value: config.ecomateConnected ? "Connected" : "Standalone", href: "/admin/connection" },
  ];
  return (
    <div>
      <PageHeader title="Dashboard" />
      <p className="-mt-2 mb-3 text-xs text-muted-foreground tabular-nums">Store software version {APP_VERSION}</p>
      {proxyWarning && <AdminAlert tone="warning">{TRUST_PROXY_WARNING}</AdminAlert>}
      {ownerNeeds2fa && (
        <AdminAlert tone="warning">
          Your Owner account has no two-factor authentication. <Link href="/admin/users" className="font-bold underline">Enable 2FA</Link> to protect payments and secrets.
        </AdminAlert>
      )}
      <DemoBanner demo={demo} />
      {doneCount < steps.length && (
        <section className="mb-4 rounded-lg border border-border bg-surface-raised p-4 shadow-sm sm:p-5" aria-label="Store setup checklist">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold">Finish setting up your store</h2>
            <Badge tone={doneCount === steps.length ? "success" : "warning"}><span className="tabular-nums">{doneCount} of {steps.length} done</span></Badge>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface" role="progressbar"
            aria-valuenow={doneCount} aria-valuemin={0} aria-valuemax={steps.length} aria-label="Setup progress">
            <div className="h-full rounded-full bg-accent transition-[width] duration-(--motion-base)"
              style={{ width: `${(doneCount / steps.length) * 100}%` }} />
          </div>
          <ul className="mt-4 grid gap-1">
            {steps.map((step) => (
              <li key={step.id}>
                <Link href={step.href}
                  className="flex min-h-11 items-center gap-3 rounded-md px-2 py-2 hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
                  {step.done
                    ? <CheckCircle2 size={20} className="shrink-0 text-success" aria-hidden />
                    : <Circle size={20} className="shrink-0 text-muted-foreground" aria-hidden />}
                  <span className="min-w-0">
                    <span className={`block text-sm font-semibold ${step.done ? "text-muted-foreground line-through" : ""}`}>{step.label}</span>
                    <span className="block text-xs text-muted-foreground">{step.hint}</span>
                  </span>
                  <span className="ml-auto shrink-0 text-sm font-medium text-accent">{step.done ? "Review" : "Set up"}</span>
                </Link>
              </li>
            ))}
          </ul>
          {totalProducts === 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-border pt-4">
              <Link href="/admin/products/new" className={adminButtonClasses("primary")}>Add a product</Link>
              {isOwner && <DemoDataButton returnTo="/admin" />}
              <p className="text-xs text-muted-foreground">Demo data never overwrites your own data and can be removed in one click.</p>
            </div>
          )}
        </section>
      )}
      {totalProducts > 0 && demoProducts === 0 && isOwner && doneCount === steps.length && (
        <div className="mb-5"><DemoDataButton returnTo="/admin" /></div>
      )}
      <div className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-4">
        {cards.map((card) => (
          <Link key={card.label} href={card.href}
            className="rounded-lg border border-border bg-surface-raised p-3 shadow-sm transition-colors duration-(--motion-fast) hover:border-border-strong hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring sm:p-4">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground sm:text-sm">
              <span className="truncate">{card.label}</span>
              {card.attention && <span aria-label="needs attention" className="h-2 w-2 shrink-0 rounded-full bg-accent" />}
            </p>
            <p className="mt-1 truncate text-xl font-bold tabular-nums sm:text-2xl">{card.value}</p>
          </Link>
        ))}
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Recent orders">
          {recentOrders.length ? (
            <ul className="grid gap-1 text-sm">
              {recentOrders.map((o) => (
                <li key={o.id}>
                  <Link href={`/admin/orders/${o.number}`}
                    className="flex min-h-11 items-center gap-x-2.5 rounded-md px-2 py-1.5 hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
                    <span className="shrink-0 font-semibold tabular-nums">#{o.number}</span>
                    <span className="min-w-0 flex-1 truncate text-muted-foreground">{o.customerName}</span>
                    <span className="hidden shrink-0 min-[420px]:inline-flex"><Badge>{ORDER_STATUS_LABELS[o.status as keyof typeof ORDER_STATUS_LABELS] ?? o.status}</Badge></span>
                    <span className="shrink-0 font-semibold tabular-nums">{formatMoney(o.total, config.currency.symbol)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted-foreground">No orders yet. Share your store link to get the first one.</p>}
          <Link href="/admin/orders" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:underline">View all orders</Link>
        </Card>
        <Card title="Recent products">
          {recentProducts.length ? (
            <ul className="grid gap-1 text-sm">
              {recentProducts.map((p) => (
                <li key={p.id}>
                  <Link href={`/admin/products/${p.id}`}
                    className="flex min-h-11 items-center gap-x-2.5 rounded-md px-2 py-1.5 hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
                    <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
                    <span className="shrink-0"><Badge tone={p.status === "published" ? "success" : "neutral"}>{p.status}</Badge></span>
                    <span className="shrink-0 font-semibold tabular-nums">{formatMoney(p.price, config.currency.symbol)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted-foreground">No products yet.</p>}
          <Link href="/admin/products" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:underline">View all products</Link>
        </Card>
      </div>
    </div>
  );
}
