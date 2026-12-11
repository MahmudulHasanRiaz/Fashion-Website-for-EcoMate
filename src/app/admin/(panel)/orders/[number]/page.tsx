import Link from "next/link";
import { formatDhakaDateTime } from "@/lib/date";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { adminAuditLog, orderItems, orders } from "@/server/db/schema";
import { ArrowLeft } from "lucide-react";
import { OrderStatusForm, PaymentVerifyForm } from "@/components/admin/order-actions";
import { loadStoreConfig } from "@/server/settings/load";
import { formatMoney } from "@/lib/money";
import { AdminAlert, Card, Field, PageHeader, SavedBanner, SubmitButton, alertCls, btnGhost, inputCls, textareaCls } from "@/components/admin/ui";
import { saveOrderCourierNote, settleOrderPayment, updateOrderStatus } from "@/server/admin/actions";
import { allowedNextStatuses } from "@/commerce/order-status";
import { requireStaff } from "@/server/auth/session";
import { maskPhone } from "@/lib/validate";
import { orderSourceLabel } from "@/commerce/manual-order";
export const dynamic = "force-dynamic";
export const metadata = { title: "Order" };
export default async function OrderDetailPage({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { number } = await params; const { saved, error } = await searchParams; const db = getDb();
  const rows = await db.select().from(orders).where(eq(orders.number, number)).limit(1);
  const o = rows[0]; if (!o) notFound();
  const [items, config, me, auditRows] = await Promise.all([
    db.select().from(orderItems).where(eq(orderItems.orderId, o.id)), loadStoreConfig(),
    requireStaff().catch(() => null),
    db.select().from(adminAuditLog).where(eq(adminAuditLog.target, o.number))
      .orderBy(desc(adminAuditLog.id)).limit(20).catch(() => []),
  ]);
  const nextStatuses = allowedNextStatuses(o.status);
  const timeline = [
    ...auditRows.map((r) => ({
      at: r.createdAt,
      label: r.action === "order.status" ? `Status ${r.detail ?? ""}`.trim()
        : r.action === "payment.verify" ? `Payment ${r.detail ?? ""}`.trim()
        : r.action === "payment.settle" ? `Payment marked ${r.detail ?? ""}`.trim()
        : r.action === "order.courier" ? `Courier / note: ${r.detail ?? ""}`.trim()
        : `${r.action}${r.detail ? ` — ${r.detail}` : ""}`,
    })),
    ...(o.paymentVerifiedAt ? [{ at: o.paymentVerifiedAt, label: "Payment verified" }] : []),
    { at: o.createdAt, label: "Order placed" },
  ].sort((a, b) => +new Date(b.at) - +new Date(a.at));
  const isStaffOnly = (me as { role?: string } | null)?.role === "staff";
  const m = (v: number) => formatMoney(v, config.currency.symbol);
  return <div>
    <Link href="/admin/orders"
      className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
      <ArrowLeft size={16} aria-hidden /> Back to orders
    </Link>
    <PageHeader title={`Order #${o.number}`}>{!isStaffOnly && <Link href={`/admin/orders/${o.number}/invoice`} className={btnGhost}>Print invoice</Link>}</PageHeader>
    <SavedBanner saved={saved} />
    {error && error !== "verify-in-ecomate" && <AdminAlert tone="danger">{error}</AdminAlert>}
    {error === "verify-in-ecomate" && (
      <AdminAlert tone="warning">
        EcoMate is connected — verify this payment in EcoMate. The status syncs back here.
      </AdminAlert>
    )}
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="grid content-start gap-4 lg:col-span-2">
        <Card title="Items"><div className="grid gap-2 text-sm">
          {items.map((i) => <div key={i.id} className="flex justify-between gap-3"><span className="min-w-0 break-words">{i.name} <span className="text-muted-foreground tabular-nums">{[i.size, i.colour].filter(Boolean).join(" / ")} × {i.qty}</span></span><span className="shrink-0 tabular-nums">{m(i.price * i.qty)}</span></div>)}
          <div className="mt-2 grid gap-1 border-t border-border pt-2">
            <div className="flex justify-between"><span>Subtotal</span><span className="tabular-nums">{m(o.subtotal)}</span></div>
            {o.discount > 0 && <div className="flex justify-between"><span className="min-w-0 break-words">Discount {o.couponCode ? `(${o.couponCode})` : ""}{o.manualDiscount > 0 ? ` incl. manual ${m(o.manualDiscount)}` : ""}</span><span className="shrink-0 tabular-nums">−{m(o.discount)}</span></div>}
            <div className="flex justify-between"><span>Delivery</span><span className="tabular-nums">{m(o.deliveryCharge)}</span></div>
            <div className="flex justify-between font-bold"><span>Total</span><span className="tabular-nums">{m(o.total)}</span></div>
          </div></div></Card>
        <Card title="Customer"><div className="grid gap-1 text-sm">
          <p className="font-semibold break-words">{o.customerName}</p>
          {isStaffOnly ? (
            <p>{maskPhone(o.phone)} <span className="text-muted-foreground">(full contact details are Manager-only)</span></p>
          ) : (
            <p className="[overflow-wrap:anywhere]"><a href={`tel:${o.phone}`} className="font-medium tabular-nums hover:underline">{o.phone}</a>{o.email ? <> · <a href={`mailto:${o.email}`} className="hover:underline">{o.email}</a></> : ""}</p>
          )}
          <p className="text-muted-foreground break-words">{[isStaffOnly ? null : o.addressLine, o.thana, o.district].filter(Boolean).join(", ")}</p>
          {o.note && <p className="break-words">Note: {o.note}</p>}</div></Card>
      </div>
      <div className="grid content-start gap-4">
        <Card title="Status">
          {(nextStatuses.includes("shipped") || nextStatuses.includes("delivered")) && (
            <div className="mb-3 flex flex-wrap gap-2">
              {nextStatuses.includes("shipped") && (
                <form action={updateOrderStatus}>
                  <input type="hidden" name="number" value={o.number} />
                  <input type="hidden" name="status" value="shipped" />
                  <SubmitButton admin>Mark shipped</SubmitButton>
                </form>
              )}
              {nextStatuses.includes("delivered") && (
                <form action={updateOrderStatus}>
                  <input type="hidden" name="number" value={o.number} />
                  <input type="hidden" name="status" value="delivered" />
                  <SubmitButton admin>Mark delivered</SubmitButton>
                </form>
              )}
            </div>
          )}
          <OrderStatusForm number={o.number} status={o.status} canCancelRefund={!isStaffOnly} paymentMethod={o.paymentMethod} paymentStatus={o.paymentStatus} />
          <p className="mt-3 text-xs text-muted-foreground">Source: {orderSourceLabel(o.source)} · EcoMate sync: <span className="capitalize">{o.syncState}</span></p>
        </Card>
        <Card title="Payment">
          <div className="grid gap-1 text-sm">
            <p className="capitalize">{o.paymentMethod === "cod" ? "Cash on delivery" : `Manual — ${o.manualGatewayName ?? ""}`}</p>
            <p className="capitalize">Status: {o.paymentStatus.replaceAll("_", " ")}</p>
            {o.transactionId && <p className="break-all tabular-nums">Transaction ID: {o.transactionId}</p>}
            {o.senderNumber && <p className="tabular-nums">Sender: {o.senderNumber}</p>}
            {o.paymentMethod === "manual" && (
              <p className="font-semibold tabular-nums">Expected amount: {m(o.total)}</p>
            )}
            {o.paymentVerifiedAt && (
              <p className="text-muted-foreground tabular-nums">Verified: {formatDhakaDateTime(o.paymentVerifiedAt)}</p>
            )}
          </div>
          {o.paymentMethod === "manual" && o.paymentStatus === "pending_verification" && !config.ecomateConnected && (
            <PaymentVerifyForm number={o.number} />
          )}
          {!config.ecomateConnected && !isStaffOnly && o.paymentMethod === "cod" && o.paymentStatus === "unpaid" && (
            <form action={settleOrderPayment} className="mt-3">
              <input type="hidden" name="number" value={o.number} />
              <input type="hidden" name="decision" value="paid" />
              <SubmitButton admin>Mark COD paid</SubmitButton>
            </form>
          )}
          {!config.ecomateConnected && !isStaffOnly && o.paymentStatus === "refund_due" && (
            <form action={settleOrderPayment} className="mt-3">
              <input type="hidden" name="number" value={o.number} />
              <input type="hidden" name="decision" value="refunded" />
              <SubmitButton admin>Mark refunded</SubmitButton>
            </form>
          )}
          {config.ecomateConnected && (
            <p className={`mt-3 ${alertCls("info")}`}>
              Connected to EcoMate: payment verification happens in EcoMate and the status
              syncs back here, so approve/reject is disabled in this store.
            </p>
          )}
        </Card>
        <Card title="Courier & note">
          {(o.courierName || o.courierTrackingId) && (
            <p className="mb-3 text-sm break-words">
              {[o.courierName, o.courierTrackingId].filter(Boolean).join(" · ")}
              {o.courierTrackingUrl ? <> · <a href={o.courierTrackingUrl} target="_blank" rel="noreferrer" className="font-semibold underline">Track parcel</a></> : null}
            </p>
          )}
          <form action={saveOrderCourierNote} className="grid gap-3">
            <input type="hidden" name="number" value={o.number} />
            <Field label="Courier name">
              <input name="courierName" autoComplete="off" defaultValue={o.courierName ?? ""} placeholder="e.g. Steadfast" className={inputCls} />
            </Field>
            <Field label="Tracking ID">
              <input name="courierTrackingId" autoComplete="off" defaultValue={o.courierTrackingId ?? ""} className={`${inputCls} tabular-nums`} />
            </Field>
            <Field label="Tracking link (optional)">
              <input name="courierTrackingUrl" type="url" autoComplete="off" defaultValue={o.courierTrackingUrl ?? ""} placeholder="https://…" className={inputCls} />
            </Field>
            <Field label="Note for the customer (optional)" hint="Shown with the order status.">
              <textarea name="statusNote" rows={2} maxLength={500} defaultValue={o.statusNote ?? ""} className={textareaCls} />
            </Field>
            <SubmitButton admin>Save courier & note</SubmitButton>
          </form>
        </Card>
        <Card title="Timeline">
          <ol className="grid gap-2.5 text-sm">
            {timeline.map((e, i) => (
              <li key={i} className="flex gap-2.5">
                <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand" />
                <span className="min-w-0">
                  <span className="block break-words font-medium">{e.label}</span>
                  <span className="block text-xs tabular-nums text-muted-foreground">{formatDhakaDateTime(e.at)}</span>
                </span>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </div></div>;
}
