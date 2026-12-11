import Link from "next/link";
import { and, count, desc, eq, gte, like, lte, or } from "drizzle-orm";
import { getDb } from "@/server/db";
import { orders } from "@/server/db/schema";
import { ORDER_STATUSES, ORDER_STATUS_LABELS } from "@/commerce/order-status";
import { loadStoreConfig } from "@/server/settings/load";
import { formatMoney } from "@/lib/money";
import { ADMIN_PER_PAGE, clampPage, parsePage } from "@/lib/admin-list";
import { Badge, EmptyState, Field, PageHeader, SearchableSelect, inputCls, SubmitButton } from "@/components/admin/ui";
import { ClearFilters, MobileCard, Pagination, ResultsSummary } from "@/components/admin/list-ui";
import { requireStaff } from "@/server/auth/session";
import { maskPhone } from "@/lib/validate";
export const dynamic = "force-dynamic";
export const metadata = { title: "Orders" };

const PAYMENT_STATUSES = [
  { value: "unpaid", label: "Unpaid" },
  { value: "pending_verification", label: "Pending verification" },
  { value: "paid", label: "Paid" },
  { value: "rejected", label: "Rejected" },
];

export default async function OrdersPage({ searchParams }: {
  searchParams: Promise<{ q?: string; status?: string; payment?: string; from?: string; to?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const { q = "", status = "", payment = "", from = "", to = "" } = sp;
  const conds = [
    q ? or(like(orders.number, `%${q}%`), like(orders.phone, `%${q}%`), like(orders.customerName, `%${q}%`)) : undefined,
    status ? eq(orders.status, status) : undefined,
    payment ? eq(orders.paymentStatus, payment) : undefined,
    from ? gte(orders.createdAt, new Date(`${from}T00:00:00`)) : undefined,
    to ? lte(orders.createdAt, new Date(`${to}T23:59:59`)) : undefined,
  ].filter(Boolean);
  const where = conds.length ? and(...conds) : undefined;
  const db = getDb();
  const me = await requireStaff().catch(() => null);
  const isStaffOnly = (me as { role?: string } | null)?.role === "staff";
  const phoneOf = (phone: string) => (isStaffOnly ? maskPhone(phone) : phone);
  const [totalRows, config] = await Promise.all([
    db.select({ c: count() }).from(orders).where(where),
    loadStoreConfig(),
  ]);
  const total = totalRows[0]?.c ?? 0;
  const page = clampPage(parsePage(sp.page), total);
  const rows = await db.select().from(orders).where(where)
    .orderBy(desc(orders.createdAt)).limit(ADMIN_PER_PAGE).offset((page - 1) * ADMIN_PER_PAGE);
  const filtersActive = Boolean(q || status || payment || from || to);
  const params = { q, status, payment, from, to };
  const statusBadge = (o: typeof rows[number]) => (
    <Badge tone={o.status === "pending" ? "warning" : o.status === "cancelled" || o.status === "returned" || o.status === "refunded" ? "danger" : o.status === "delivered" || o.status === "completed" ? "success" : "info"}>
      {ORDER_STATUS_LABELS[o.status as keyof typeof ORDER_STATUS_LABELS] ?? o.status}
    </Badge>
  );
  const paymentText = (o: typeof rows[number]) =>
    `${o.paymentMethod === "cod" ? "COD" : "Manual"} · ${o.paymentStatus.replaceAll("_", " ")}`;
  return (
    <div>
      <PageHeader title="Orders" />
      <form className="mb-4 flex flex-wrap items-end gap-2" role="search">
        <Field label="Search" className="min-w-44 flex-1 sm:max-w-xs">
          <input autoComplete="off" name="q" defaultValue={q} placeholder="Order no, phone or name" className={inputCls} />
        </Field>
        <Field label="Status" className="w-44">
          <SearchableSelect name="status" defaultValue={status} placeholder="All status"
            options={ORDER_STATUSES.map((s) => ({ value: s, label: ORDER_STATUS_LABELS[s] }))} />
        </Field>
        <Field label="Payment" className="w-44">
          <SearchableSelect name="payment" defaultValue={payment} placeholder="All payments" options={PAYMENT_STATUSES} />
        </Field>
        <Field label="From" className="w-40">
          <input name="from" type="date" defaultValue={from} className={inputCls} />
        </Field>
        <Field label="To" className="w-40">
          <input name="to" type="date" defaultValue={to} className={inputCls} />
        </Field>
        <SubmitButton admin variant="outline">Filter</SubmitButton>
        <ClearFilters href="/admin/orders" active={filtersActive} />
      </form>
      <div className="mb-3"><ResultsSummary page={page} total={total} noun="orders" /></div>
      {rows.length === 0 ? (
        filtersActive ? (
          <EmptyState title="No orders match these filters"
            body="Try widening the date range or clearing the filters."
            actionHref="/admin/orders" actionLabel="Clear filters" />
        ) : (
          <EmptyState title="No orders yet"
            body="Orders from your storefront will appear here as soon as customers check out."
            actionHref="/" actionLabel="View store" />
        )
      ) : (
        <>
          <div className="grid gap-3 md:hidden">
            {rows.map((o) => (
              <MobileCard key={o.id}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={`/admin/orders/${o.number}`} className="font-semibold hover:underline">#{o.number}</Link>
                    <p className="truncate text-xs text-muted-foreground">{o.customerName} · {phoneOf(o.phone)}</p>
                    <p className="text-xs text-muted-foreground">{o.createdAt.toLocaleString("en-GB")}</p>
                  </div>
                  <p className="shrink-0 font-bold">{formatMoney(o.total, config.currency.symbol)}</p>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  {statusBadge(o)}
                  <span className="capitalize">{paymentText(o)}</span>
                  <span className="capitalize">Sync: {o.syncState}</span>
                </div>
              </MobileCard>
            ))}
          </div>
          <div className="hidden overflow-x-auto rounded-xl border border-border md:block">
            <table className="w-full min-w-[640px] text-sm">
              <thead><tr className="border-b border-border bg-surface text-left">
                <th scope="col" className="p-3">Order</th><th scope="col" className="p-3">Customer</th>
                <th scope="col" className="p-3">Total</th><th scope="col" className="p-3">Payment</th>
                <th scope="col" className="p-3">Status</th><th scope="col" className="p-3">Sync</th>
              </tr></thead>
              <tbody>{rows.map((o) => (
                <tr key={o.id} className="border-b border-border last:border-0">
                  <td className="p-3"><Link href={`/admin/orders/${o.number}`} className="font-semibold hover:underline">#{o.number}</Link>
                    <span className="block text-xs text-muted-foreground">{o.createdAt.toLocaleString("en-GB")}</span></td>
                  <td className="p-3">{o.customerName}<span className="block text-xs text-muted-foreground">{phoneOf(o.phone)}</span></td>
                  <td className="p-3">{formatMoney(o.total, config.currency.symbol)}</td>
                  <td className="p-3 capitalize">{paymentText(o)}</td>
                  <td className="p-3">{statusBadge(o)}</td>
                  <td className="p-3 capitalize">{o.syncState}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </>
      )}
      <Pagination basePath="/admin/orders" params={params} page={page} total={total} label="Order pages" />
    </div>
  );
}
