import Link from "next/link";
import { requireStaff } from "@/server/auth/session";
import { formatDhakaDate } from "@/lib/date";
import { and, count, desc, eq, inArray, isNotNull, isNull, like, or, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { blockedContacts, customers, orders } from "@/server/db/schema";
import { deleteBlocked, saveBlocked } from "@/server/admin/actions";
import { loadStoreConfig } from "@/server/settings/load";
import { formatMoney } from "@/lib/money";
import { ADMIN_PER_PAGE, clampPage, parsePage } from "@/lib/admin-list";
import { AdminEmptyState, Badge, Card, ConfirmButton, Field, PageHeader, SavedBanner, alertCls, filterBarCls, filterFieldCls, filterSearchCls, inputCls, selectCls, tableCls, tableWrapCls, tdCls, tdNumCls, thCls, thNumCls, trCls, SubmitButton } from "@/components/admin/ui";
import { ClearFilters, ForbiddenState, MobileCard, Pagination, ResultsSummary } from "@/components/admin/list-ui";
import { escapeLikePattern } from "@/lib/validate";
export const dynamic = "force-dynamic";
export const metadata = { title: "Customers" };
export default async function CustomersPage({ searchParams }: {
  searchParams: Promise<{ q?: string; account?: string; page?: string; bpage?: string; saved?: string }>;
}) {
  const staff = await requireStaff("manager").catch(() => null);
  if (!staff) return <ForbiddenState section="Customers" requiredRole="manager" />;
  const sp = await searchParams;
  const { q = "", account = "", saved } = sp;
  const db = getDb();
  const conds = [
    q ? or(like(customers.name, `%${escapeLikePattern(q)}%`), like(customers.phone, `%${escapeLikePattern(q)}%`), like(customers.email, `%${escapeLikePattern(q)}%`)) : undefined,
    account === "yes" ? isNotNull(customers.userId) : account === "guest" ? isNull(customers.userId) : undefined,
  ].filter(Boolean);
  const where = conds.length ? and(...conds) : undefined;
  const [totalRows, blockedTotalRows, config] = await Promise.all([
    db.select({ c: count() }).from(customers).where(where),
    db.select({ c: count() }).from(blockedContacts),
    loadStoreConfig(),
  ]);
  const total = totalRows[0]?.c ?? 0;
  const blockedTotal = blockedTotalRows[0]?.c ?? 0;
  const page = clampPage(parsePage(sp.page), total);
  const bpage = clampPage(parsePage(sp.bpage), blockedTotal);
  const [rows, blocked] = await Promise.all([
    db.select().from(customers).where(where).orderBy(desc(customers.createdAt))
      .limit(ADMIN_PER_PAGE).offset((page - 1) * ADMIN_PER_PAGE),
    db.select().from(blockedContacts).orderBy(desc(blockedContacts.createdAt))
      .limit(ADMIN_PER_PAGE).offset((bpage - 1) * ADMIN_PER_PAGE),
  ]);
  // Order stats only for the phones on this page (not the whole table).
  const stats = new Map<string, { count: number; total: number; last: Date | null }>();
  if (rows.length) {
    const agg = await db.select({ phone: orders.phone, count: sql<number>`count(*)`, total: sql<number>`coalesce(sum(${orders.total}),0)`, last: sql<string | null>`max(${orders.createdAt})` })
      .from(orders).where(and(inArray(orders.phone, rows.map((r) => r.phone)), eq(orders.isDemo, false))).groupBy(orders.phone);
    for (const a of agg) stats.set(a.phone, { count: Number(a.count), total: Number(a.total), last: a.last ? new Date(a.last) : null });
  }
  const filtersActive = Boolean(q || account);
  const ordersHref = (phone: string) => `/admin/orders?q=${encodeURIComponent(phone)}`;
  return (
    <div>
      <PageHeader title="Customers" /><SavedBanner saved={saved} />
      <form className={filterBarCls} role="search">
        <Field label="Search" className={filterSearchCls}>
          <input autoComplete="off" name="q" defaultValue={q} placeholder="Name, phone or email" className={inputCls} />
        </Field>
        <SubmitButton admin variant="outline">Search</SubmitButton>
        <Field label="Account" className={filterFieldCls}>
          <select name="account" defaultValue={account} className={selectCls}>
            <option value="">All customers</option><option value="yes">Has account</option><option value="guest">Guest checkout</option>
          </select>
        </Field>
      </form>
      <div className="mb-3 flex flex-wrap gap-1.5 text-xs font-medium">
        <Badge>{total} customer{total === 1 ? "" : "s"}</Badge><Badge>{blockedTotal} blocked</Badge>
      </div>
      <div className="grid items-start gap-3 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <div className="mb-2 flex items-center justify-between gap-2">
            <ResultsSummary page={page} total={total} noun="customers" />
            <ClearFilters href="/admin/customers" active={filtersActive} />
          </div>
          {rows.length === 0 ? (
            filtersActive ? (
              <AdminEmptyState title="No customers match" body="Try a different search or clear the filters."
                actionHref="/admin/customers" actionLabel="Clear filters" />
            ) : (
              <AdminEmptyState title="No customers yet"
                body="Customers appear here after their first order or when they create an account." />
            )
          ) : (
            <>
              <div className="grid gap-2 md:hidden">
                {rows.map((c) => (
                  <MobileCard key={c.id}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{c.name}</p>
                        <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{c.phone}{c.email ? ` · ${c.email}` : ""}</p>
                      </div>
                      <Badge>{c.userId ? "Account" : "Guest"}</Badge>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <p className="min-w-0 truncate text-xs text-muted-foreground tabular-nums">
                        {stats.get(c.phone)?.count ?? 0} order{(stats.get(c.phone)?.count ?? 0) === 1 ? "" : "s"} · {formatMoney(stats.get(c.phone)?.total ?? 0, config.currency.symbol)}
                        {stats.get(c.phone)?.last ? ` · ${formatDhakaDate(stats.get(c.phone)!.last!)}` : ""}
                      </p>
                      <Link href={ordersHref(c.phone)}
                        className="inline-flex min-h-10 shrink-0 items-center rounded-md border border-border-strong px-2.5 text-xs font-semibold hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
                        Orders
                      </Link>
                    </div>
                  </MobileCard>
                ))}
              </div>
              <div className={tableWrapCls}>
                <table className={tableCls}>
                  <colgroup><col /><col className="w-[14%]" /><col className="w-[16%]" /><col className="w-[16%]" /></colgroup>
                  <thead><tr className="border-b border-border bg-surface">
                    <th scope="col" className={thCls}>Customer</th><th scope="col" className={thNumCls}>Orders</th>
                    <th scope="col" className={thNumCls}>Spent</th><th scope="col" className={thCls}>Account</th>
                  </tr></thead>
                  <tbody>{rows.map((c) => (
                    <tr key={c.id} className={trCls}>
                      <td className={tdCls}><Link href={ordersHref(c.phone)} className="block truncate font-semibold hover:underline focus-visible:outline-2 focus-visible:outline-ring" title={`View orders from ${c.name}`}>{c.name}</Link>
                        <span className="block text-xs text-muted-foreground tabular-nums [overflow-wrap:anywhere]">{c.phone}{c.email ? ` · ${c.email}` : ""}</span></td>
                      <td className={tdNumCls}><Link href={ordersHref(c.phone)} className="inline-flex min-h-11 items-center rounded-md px-2 font-semibold hover:underline focus-visible:outline-2 focus-visible:outline-ring">{stats.get(c.phone)?.count ?? 0}</Link></td>
                      <td className={`${tdNumCls} font-semibold`}>{formatMoney(stats.get(c.phone)?.total ?? 0, config.currency.symbol)}
                        {stats.get(c.phone)?.last ? <span className="block text-xs font-normal text-muted-foreground">last {formatDhakaDate(stats.get(c.phone)!.last!)}</span> : null}</td>
                      <td className={tdCls}>{c.userId ? "Yes" : "Guest"}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </>
          )}
          <Pagination basePath="/admin/customers" params={{ q, account, bpage: bpage > 1 ? String(bpage) : "" }}
            page={page} total={total} label="Customer pages" />
        </div>
        <Card title="Blocked phone / IP">
          <p className={`mb-3 ${alertCls("warning")} text-xs`}>
            Blocking stops checkout from that phone number or IP address. Use it only for
            repeat fake orders — a shared IP (office, hostel) can block real customers too.
          </p>
          <details className="group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center text-sm font-semibold text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
              <span className="group-open:hidden">Block a phone or IP…</span>
              <span className="hidden group-open:inline">Close block form</span>
            </summary>
            <form action={saveBlocked} className="mt-3 grid gap-3">
              <Field label="Phone"><input autoComplete="tel" type="tel" name="phone" className={inputCls} placeholder="01XXXXXXXXX" /></Field>
              <Field label="IP address"><input autoComplete="off" name="ip" className={inputCls} placeholder="203.0.113.10" /></Field>
              <Field label="Reason"><input name="reason" className={inputCls} placeholder="e.g. 3 fake orders" /></Field>
              <ConfirmButton label="Block" confirmLabel="Confirm block" variant="danger"
                title="Block this phone / IP?"
                body="Checkout from this phone number or IP address will be refused until you unblock it." />
            </form>
          </details>
          <div className="mt-4 border-t border-border pt-3">
            <ResultsSummary page={bpage} total={blockedTotal} noun="blocked contacts" />
            <div className="mt-2 grid gap-1 text-sm">
              {blocked.map((b) => (
                <form key={b.id} action={deleteBlocked} className="flex items-center justify-between gap-2">
                  <input type="hidden" name="id" value={b.id} />
                  <span className="min-w-0 truncate tabular-nums" title={b.phone ?? b.ip ?? undefined}>{b.phone ?? b.ip}
                    {b.reason ? <span className="block truncate text-xs text-muted-foreground">{b.reason}</span> : null}</span>
                  <ConfirmButton label="Unblock" confirmLabel="Confirm unblock"
                    title={`Unblock ${b.phone ?? b.ip}?`} body="This phone / IP will be able to check out again." />
                </form>
              ))}
              {blocked.length === 0 && <p className="text-muted-foreground">No phone numbers or IPs are blocked.</p>}
            </div>
            <Pagination basePath="/admin/customers" pageParam="bpage"
              params={{ q, account, page: page > 1 ? String(page) : "" }}
              page={bpage} total={blockedTotal} label="Blocked contact pages" />
          </div>
        </Card>
      </div>
    </div>
  );
}
