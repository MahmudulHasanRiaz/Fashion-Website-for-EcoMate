import Link from "next/link";
import { and, desc, eq, gte, like, or } from "drizzle-orm";
import { getDb } from "@/server/db";
import { orders } from "@/server/db/schema";
import { ORDER_STATUSES, ORDER_STATUS_LABELS } from "@/commerce/order-status";
import { loadStoreConfig } from "@/server/settings/load";
import { formatMoney } from "@/lib/money";
import { PageHeader, inputCls, SubmitButton } from "@/components/admin/ui";
export const dynamic = "force-dynamic";
export const metadata = { title: "Orders" };
export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; from?: string }> }) {
  const { q = "", status = "", from = "" } = await searchParams;
  const conds = [
    q ? or(like(orders.number, `%${q}%`), like(orders.phone, `%${q}%`), like(orders.customerName, `%${q}%`)) : undefined,
    status ? eq(orders.status, status) : undefined,
    from ? gte(orders.createdAt, new Date(from)) : undefined,
  ].filter(Boolean);
  const [rows, config] = await Promise.all([
    getDb().select().from(orders).where(conds.length ? and(...conds) : undefined).orderBy(desc(orders.createdAt)).limit(100),
    loadStoreConfig(),
  ]);
  return <div><PageHeader title="Orders" />
    <form className="mb-4 flex flex-wrap gap-2">
      <input aria-label="Order no, phone or name" autoComplete="off" name="q" defaultValue={q} placeholder="Order no, phone or name" className={`${inputCls} max-w-xs`} />
      <select name="status" defaultValue={status} className={`${inputCls} max-w-44`}><option value="">All status</option>
        {ORDER_STATUSES.map((s) => <option key={s} value={s}>{ORDER_STATUS_LABELS[s]}</option>)}</select>
      <input name="from" type="date" defaultValue={from} className={`${inputCls} max-w-44`} />
      <SubmitButton admin variant="outline">Filter</SubmitButton>
    </form>
    <div className="overflow-x-auto rounded-xl border border-border"><table className="w-full min-w-[720px] text-sm">
      <thead><tr className="border-b border-border bg-surface text-left"><th className="p-3">Order</th><th className="p-3">Customer</th><th className="p-3">Total</th><th className="p-3">Payment</th><th className="p-3">Status</th><th className="p-3">Sync</th></tr></thead>
      <tbody>{rows.map((o) => <tr key={o.id} className="border-b border-border last:border-0">
        <td className="p-3"><Link href={`/admin/orders/${o.number}`} className="font-semibold hover:underline">#{o.number}</Link>
          <span className="block text-xs text-muted-foreground">{o.createdAt.toLocaleString("en-GB")}</span></td>
        <td className="p-3">{o.customerName}<span className="block text-xs text-muted-foreground">{o.phone}</span></td>
        <td className="p-3">{formatMoney(o.total, config.currency.symbol)}</td>
        <td className="p-3 capitalize">{o.paymentMethod} · {o.paymentStatus.replaceAll("_", " ")}</td>
        <td className="p-3">{ORDER_STATUS_LABELS[o.status as keyof typeof ORDER_STATUS_LABELS] ?? o.status}</td>
        <td className="p-3 capitalize">{o.syncState}</td></tr>)}
        {rows.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">No orders found.</td></tr>}
      </tbody></table></div></div>;
}
