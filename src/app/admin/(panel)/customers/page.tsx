import { requireStaffPage } from "@/server/auth/session";
import { desc, like, or, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { blockedContacts, customers, orders } from "@/server/db/schema";
import { deleteBlocked, saveBlocked } from "@/server/admin/actions";
import { loadStoreConfig } from "@/server/settings/load";
import { formatMoney } from "@/lib/money";
import { Card, ConfirmButton, Field, PageHeader, SavedBanner, inputCls, SubmitButton } from "@/components/admin/ui";
export const dynamic = "force-dynamic";
export const metadata = { title: "Customers" };
export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string; saved?: string }> }) {
  await requireStaffPage("manager");
  const { q = "", saved } = await searchParams; const db = getDb();
  const [rows, blocked, config] = await Promise.all([
    db.select().from(customers).where(q ? or(like(customers.name, `%${q}%`), like(customers.phone, `%${q}%`)) : undefined).orderBy(desc(customers.createdAt)).limit(100),
    db.select().from(blockedContacts).orderBy(desc(blockedContacts.createdAt)).limit(100),
    loadStoreConfig(),
  ]);
  const stats = new Map<string, { count: number; total: number }>();
  if (rows.length) {
    const agg = await db.select({ phone: orders.phone, count: sql<number>`count(*)`, total: sql<number>`coalesce(sum(${orders.total}),0)` })
      .from(orders).groupBy(orders.phone);
    for (const a of agg) stats.set(a.phone, { count: Number(a.count), total: Number(a.total) });
  }
  return <div><PageHeader title="Customers" /><SavedBanner saved={saved} />
    <form className="mb-4 flex gap-2"><input aria-label="Search name or phone" autoComplete="off" name="q" defaultValue={q} placeholder="Search name or phone" className={`${inputCls} max-w-xs`} /><SubmitButton admin variant="outline">Search</SubmitButton></form>
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="overflow-x-auto rounded-xl border border-border lg:col-span-2"><table className="w-full min-w-[560px] text-sm">
        <thead><tr className="border-b border-border bg-surface text-left"><th className="p-3">Customer</th><th className="p-3">Orders</th><th className="p-3">Spent</th><th className="p-3">Account</th></tr></thead>
        <tbody>{rows.map((c) => <tr key={c.id} className="border-b border-border last:border-0">
          <td className="p-3"><span className="font-semibold">{c.name}</span><span className="block text-xs text-muted-foreground">{c.phone}{c.email ? ` · ${c.email}` : ""}</span></td>
          <td className="p-3">{stats.get(c.phone)?.count ?? 0}</td>
          <td className="p-3">{formatMoney(stats.get(c.phone)?.total ?? 0, config.currency.symbol)}</td>
          <td className="p-3">{c.userId ? "Yes" : "Guest"}</td></tr>)}
          {rows.length === 0 && <tr><td colSpan={4} className="p-6 text-center text-muted-foreground">No customers yet.</td></tr>}
        </tbody></table></div>
      <Card title="Blocked phone / IP">
        <form action={saveBlocked} className="grid gap-3">
          <Field label="Phone"><input autoComplete="tel" name="phone" className={inputCls} placeholder="01XXXXXXXXX" /></Field>
          <Field label="IP address"><input name="ip" className={inputCls} /></Field>
          <Field label="Reason"><input name="reason" className={inputCls} /></Field>
          <SubmitButton admin>Block</SubmitButton>
        </form>
        <div className="mt-4 grid gap-2 text-sm">
          {blocked.map((b) => <form key={b.id} action={deleteBlocked} className="flex items-center justify-between gap-2">
            <input type="hidden" name="id" value={b.id} />
            <span>{b.phone ?? b.ip}{b.reason ? <span className="block text-xs text-muted-foreground">{b.reason}</span> : null}</span>
            <ConfirmButton label="Unblock" confirmLabel="Confirm unblock" /></form>)}
          {blocked.length === 0 && <p className="text-muted-foreground">Nobody blocked.</p>}
        </div>
      </Card>
    </div></div>;
}
