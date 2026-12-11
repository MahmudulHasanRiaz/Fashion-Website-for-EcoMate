import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { orderItems, orders } from "@/server/db/schema";
import { ArrowLeft } from "lucide-react";
import { OrderStatusForm, PaymentVerifyForm } from "@/components/admin/order-actions";
import { loadStoreConfig } from "@/server/settings/load";
import { formatMoney } from "@/lib/money";
import { Card, PageHeader, SavedBanner, btnGhost } from "@/components/admin/ui";
import { requireStaff } from "@/server/auth/session";
import { maskPhone } from "@/lib/validate";
export const dynamic = "force-dynamic";
export const metadata = { title: "Order" };
export default async function OrderDetailPage({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { number } = await params; const { saved, error } = await searchParams; const db = getDb();
  const rows = await db.select().from(orders).where(eq(orders.number, number)).limit(1);
  const o = rows[0]; if (!o) notFound();
  const [items, config, me] = await Promise.all([
    db.select().from(orderItems).where(eq(orderItems.orderId, o.id)), loadStoreConfig(),
    requireStaff().catch(() => null),
  ]);
  const isStaffOnly = (me as { role?: string } | null)?.role === "staff";
  const m = (v: number) => formatMoney(v, config.currency.symbol);
  return <div>
    <Link href="/admin/orders"
      className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
      <ArrowLeft size={16} aria-hidden /> Back to orders
    </Link>
    <PageHeader title={`Order #${o.number}`}>{!isStaffOnly && <Link href={`/admin/orders/${o.number}/invoice`} className={btnGhost}>Print invoice</Link>}</PageHeader>
    <SavedBanner saved={saved} />
    {error && error !== "verify-in-ecomate" && (
      <p role="alert" className="mb-4 rounded-md border border-danger bg-danger-surface px-3 py-2 text-sm font-medium">{error}</p>
    )}
    {error === "verify-in-ecomate" && (
      <p role="alert" className="mb-4 rounded-md border border-warning bg-warning-surface px-3 py-2 text-sm font-medium">
        EcoMate is connected — verify this payment in EcoMate. The status syncs back here.
      </p>
    )}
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
          <p className="font-semibold">{o.customerName}</p>
          {isStaffOnly ? (
            <p>{maskPhone(o.phone)} <span className="text-muted-foreground">(full contact details are Manager-only)</span></p>
          ) : (
            <p><a href={`tel:${o.phone}`} className="font-medium hover:underline">{o.phone}</a>{o.email ? <> · <a href={`mailto:${o.email}`} className="hover:underline">{o.email}</a></> : ""}</p>
          )}
          <p className="text-muted-foreground">{[isStaffOnly ? null : o.addressLine, o.thana, o.district].filter(Boolean).join(", ")}</p>
          {o.note && <p>Note: {o.note}</p>}</div></Card>
      </div>
      <div className="grid content-start gap-4">
        <Card title="Status">
          <OrderStatusForm number={o.number} status={o.status} />
          <p className="mt-3 text-xs text-muted-foreground">EcoMate sync: <span className="capitalize">{o.syncState}</span></p>
        </Card>
        <Card title="Payment">
          <div className="grid gap-1 text-sm">
            <p className="capitalize">{o.paymentMethod === "cod" ? "Cash on delivery" : `Manual — ${o.manualGatewayName ?? ""}`}</p>
            <p className="capitalize">Status: {o.paymentStatus.replaceAll("_", " ")}</p>
            {o.transactionId && <p>Transaction ID: {o.transactionId}</p>}
            {o.senderNumber && <p>Sender: {o.senderNumber}</p>}
            {o.paymentMethod === "manual" && (
              <p className="font-semibold">Expected amount: {m(o.total)}</p>
            )}
            {o.paymentVerifiedAt && (
              <p className="text-muted-foreground">Verified: {new Date(o.paymentVerifiedAt).toLocaleString("en-GB")}</p>
            )}
          </div>
          {o.paymentMethod === "manual" && o.paymentStatus === "pending_verification" && !config.ecomateConnected && (
            <PaymentVerifyForm number={o.number} />
          )}
          {config.ecomateConnected && (
            <p className="mt-3 rounded-md bg-info-surface px-3 py-2 text-sm font-medium">
              Connected to EcoMate: payment verification happens in EcoMate and the status
              syncs back here, so approve/reject is disabled in this store.
            </p>
          )}
        </Card>
      </div>
    </div></div>;
}
