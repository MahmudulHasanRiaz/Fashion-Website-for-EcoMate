import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { orderItems, orders } from "@/server/db/schema";
import { ORDER_STATUSES, ORDER_STATUS_LABELS } from "@/commerce/order-status";
import { updateOrderStatus, verifyManualPayment } from "@/server/admin/actions";
import { loadStoreConfig } from "@/server/settings/load";
import { formatMoney } from "@/lib/money";
import { Card, PageHeader, SavedBanner, btnGhost, inputCls, SubmitButton } from "@/components/admin/ui";
export const dynamic = "force-dynamic";
export const metadata = { title: "Order" };
export default async function OrderDetailPage({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { number } = await params; const { saved } = await searchParams; const db = getDb();
  const rows = await db.select().from(orders).where(eq(orders.number, number)).limit(1);
  const o = rows[0]; if (!o) notFound();
  const [items, config] = await Promise.all([db.select().from(orderItems).where(eq(orderItems.orderId, o.id)), loadStoreConfig()]);
  const m = (v: number) => formatMoney(v, config.currency.symbol);
  return <div>
    <PageHeader title={`Order #${o.number}`}><Link href={`/admin/orders/${o.number}/invoice`} className={btnGhost}>Print invoice</Link></PageHeader>
    <SavedBanner saved={saved} />
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="grid content-start gap-4 lg:col-span-2">
        <Card title="Items"><div className="grid gap-2 text-sm">
          {items.map((i) => <div key={i.id} className="flex justify-between gap-3"><span>{i.name} <span className="text-muted-foreground">{[i.size, i.colour].filter(Boolean).join(" / ")} × {i.qty}</span></span><span>{m(i.price * i.qty)}</span></div>)}
          <div className="mt-2 grid gap-1 border-t border-border pt-2">
            <div className="flex justify-between"><span>Subtotal</span><span>{m(o.subtotal)}</span></div>
            {o.discount > 0 && <div className="flex justify-between"><span>Discount {o.couponCode ? `(${o.couponCode})` : ""}</span><span>−{m(o.discount)}</span></div>}
            <div className="flex justify-between"><span>Delivery</span><span>{m(o.deliveryCharge)}</span></div>
            <div className="flex justify-between font-bold"><span>Total</span><span>{m(o.total)}</span></div>
          </div></div></Card>
        <Card title="Customer"><div className="grid gap-1 text-sm">
          <p className="font-semibold">{o.customerName}</p><p>{o.phone}{o.email ? ` · ${o.email}` : ""}</p>
          <p className="text-muted-foreground">{[o.addressLine, o.thana, o.district].filter(Boolean).join(", ")}</p>
          {o.note && <p>Note: {o.note}</p>}</div></Card>
      </div>
      <div className="grid content-start gap-4">
        <Card title="Status">
          <form action={updateOrderStatus} className="grid gap-2">
            <input type="hidden" name="number" value={o.number} />
            <select name="status" defaultValue={o.status} className={inputCls}>
              {ORDER_STATUSES.map((s) => <option key={s} value={s}>{ORDER_STATUS_LABELS[s]}</option>)}
            </select>
            <SubmitButton admin>Update status</SubmitButton>
          </form>
          <p className="mt-3 text-xs text-muted-foreground">EcoMate sync: {o.syncState}</p>
        </Card>
        <Card title="Payment">
          <div className="grid gap-1 text-sm">
            <p className="capitalize">{o.paymentMethod === "cod" ? "Cash on delivery" : `Manual — ${o.manualGatewayName ?? ""}`}</p>
            <p className="capitalize">Status: {o.paymentStatus.replaceAll("_", " ")}</p>
            {o.transactionId && <p>Transaction ID: {o.transactionId}</p>}
            {o.senderNumber && <p>Sender: {o.senderNumber}</p>}
          </div>
          {o.paymentMethod === "manual" && o.paymentStatus === "pending_verification" && (
            <form action={verifyManualPayment} className="mt-3 flex gap-2">
              <input type="hidden" name="number" value={o.number} />
              <SubmitButton admin name="decision" value="approve">Approve payment</SubmitButton>
              <SubmitButton admin variant="outline" name="decision" value="reject">Reject</SubmitButton>
            </form>
          )}
          {config.ecomateConnected && <p className="mt-2 text-xs text-muted-foreground">Connected mode: verification happens in EcoMate; status syncs back here.</p>}
        </Card>
      </div>
    </div></div>;
}
