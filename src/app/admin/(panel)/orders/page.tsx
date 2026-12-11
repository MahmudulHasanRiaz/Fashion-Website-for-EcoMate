import Link from "next/link";
import { formatDhakaDateTime } from "@/lib/date";
import { and, count, desc, eq, gte, like, lte, or } from "drizzle-orm";
import { getDb } from "@/server/db";
import { orders } from "@/server/db/schema";
import { ORDER_STATUSES, ORDER_STATUS_LABELS } from "@/commerce/order-status";
import { loadStoreConfig } from "@/server/settings/load";
import { formatMoney } from "@/lib/money";
import { ADMIN_PER_PAGE, clampPage, parsePage } from "@/lib/admin-list";
import { AdminEmptyState, Badge, Field, PageHeader, SearchableSelect, filterBarCls, filterFieldCls, filterSearchCls, inputCls, tableCls, tableWrapCls, tdCls, tdNumCls, thCls, thNumCls, trCls, SubmitButton } from "@/components/admin/ui";
import { ClearFilters, MobileCard, Pagination, ResultsSummary } from "@/components/admin/list-ui";
import { requireStaff } from "@/server/auth/session";
import { maskPhone } from "@/lib/validate";
import { orderSourceLabel } from "@/commerce/manual-order";
import { btnCls } from "@/components/admin/ui";
import { escapeLikePattern } from "@/lib/validate";
export const dynamic = "force-dynamic";
export const metadata = { title: "Orders" };

/** Native date controls ignore bg/text tokens for their picker glyph and
 *  segment text unless color-scheme matches the theme — without this the
 *  calendar icon/placeholder render light-on-dark and look washed out. */
const dateInputCls =
  `${inputCls} min-w-0 tabular-nums [color-scheme:light] dark:[color-scheme:dark] ` +
  "[&::-webkit-calendar-picker-indicator]:cursor-pointer dark:[&::-webkit-calendar-picker-indicator]:opacity-90";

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
    q ? or(like(orders.number, `%${escapeLikePattern(q)}%`), like(orders.phone, `%${escapeLikePattern(q)}%`), like(orders.customerName, `%${escapeLikePattern(q)}%`)) : undefined,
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
      <PageHeader title="Orders">
        {!isStaffOnly && <Link href="/admin/orders/new" className={btnCls}>New order</Link>}
      </PageHeader>
      <form className={filterBarCls} role="search">
        <Field label="Search" className={filterSearchCls}>
          <input autoComplete="off" name="q" defaultValue={q} placeholder="Order no, phone or name" className={inputCls} />
        </Field>
        <SubmitButton admin variant="outline">Filter</SubmitButton>
        <Field label="Status" className={filterFieldCls}>
          <SearchableSelect name="status" defaultValue={status} placeholder="All status"
            options={ORDER_STATUSES.map((s) => ({ value: s, label: ORDER_STATUS_LABELS[s] }))} />
        </Field>
        <Field label="Payment" className={filterFieldCls}>
          <SearchableSelect name="payment" defaultValue={payment} placeholder="All payments" options={PAYMENT_STATUSES} />
        </Field>
        <Field label="From" className={filterFieldCls}>
          <input name="from" type="date" defaultValue={from} className={dateInputCls} />
        </Field>
        <Field label="To" className={filterFieldCls}>
          <input name="to" type="date" defaultValue={to} className={dateInputCls} />
        </Field>
      </form>
      <div className="mb-2 flex items-center justify-between gap-2">
        <ResultsSummary page={page} total={total} noun="orders" />
        <ClearFilters href="/admin/orders" active={filtersActive} />
      </div>
      {rows.length === 0 ? (
        filtersActive ? (
          <AdminEmptyState title="No orders match these filters"
            body="Try widening the date range or clearing the filters."
            actionHref="/admin/orders" actionLabel="Clear filters" />
        ) : (
          <AdminEmptyState title="No orders yet"
            body="Orders from your storefront will appear here as soon as customers check out. Phone or inbox order? Create it manually."
            actionHref={isStaffOnly ? "/" : "/admin/orders/new"}
            actionLabel={isStaffOnly ? "View store" : "New order"} />
        )
      ) : (
        <>
          <div className="grid gap-2 md:hidden">
            {rows.map((o) => (
              <MobileCard key={o.id}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={`/admin/orders/${o.number}`} className="font-semibold tabular-nums hover:underline">#{o.number}</Link>
                    <p className="truncate text-xs text-muted-foreground">{o.customerName} · <span className="tabular-nums">{phoneOf(o.phone)}</span></p>
                    <p className="text-xs text-muted-foreground tabular-nums">{formatDhakaDateTime(o.createdAt)}</p>
                  </div>
                  <p className="shrink-0 font-bold tabular-nums">{formatMoney(o.total, config.currency.symbol)}</p>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  {statusBadge(o)}
                  <span className="capitalize">{paymentText(o)}</span>
                  <span>{orderSourceLabel(o.source)}</span>
                  <span className="capitalize">Sync: {o.syncState}</span>
                </div>
              </MobileCard>
            ))}
          </div>
          <div className={tableWrapCls}>
            <table className={tableCls}>
              <colgroup><col className="w-[18%]" /><col /><col className="w-[13%]" /><col className="w-[20%]" /><col className="w-[16%]" /><col className="w-[10%]" /></colgroup>
              <thead><tr className="border-b border-border bg-surface">
                <th scope="col" className={thCls}>Order</th><th scope="col" className={thCls}>Customer</th>
                <th scope="col" className={thNumCls}>Total</th><th scope="col" className={thCls}>Payment</th>
                <th scope="col" className={thCls}>Status</th><th scope="col" className={thCls}>Sync</th>
              </tr></thead>
              <tbody>{rows.map((o) => (
                <tr key={o.id} className={trCls}>
                  <td className={tdCls}><Link href={`/admin/orders/${o.number}`} className="font-semibold tabular-nums hover:underline">#{o.number}</Link>
                    <span className="block truncate text-xs text-muted-foreground tabular-nums">{formatDhakaDateTime(o.createdAt)}</span></td>
                  <td className={tdCls}><span className="block truncate" title={o.customerName}>{o.customerName}</span>
                    <span className="block truncate text-xs text-muted-foreground tabular-nums">{phoneOf(o.phone)}</span></td>
                  <td className={`${tdNumCls} font-semibold`}>{formatMoney(o.total, config.currency.symbol)}</td>
                  <td className={`${tdCls} truncate capitalize`} title={paymentText(o)}>{paymentText(o)}
                    <span className="block text-xs normal-case text-muted-foreground">{orderSourceLabel(o.source)}</span></td>
                  <td className={tdCls}>{statusBadge(o)}</td>
                  <td className={`${tdCls} truncate capitalize`}>{o.syncState}</td>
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
