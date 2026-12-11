import Link from "next/link";
import { getOrder } from "@/server/orders/queries";
import { ORDER_STATUS_LABELS, type OrderStatus } from "@/commerce/order-status";
import { formatMoney } from "@/lib/money";
import { loadStoreConfig } from "@/server/settings/load";
import { PurchaseTrack } from "@/components/storefront/PurchaseTrack";
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  return { title: `Order ${number}` };
}
export default async function OrderPage({ params, searchParams }: {
  params: Promise<{ number: string }>; searchParams: Promise<{ phone?: string }>;
}) {
  const { number } = await params;
  const { phone = "" } = await searchParams;
  const order = phone ? await getOrder(number, phone) : null;
  if (!order) return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center">
      <h1 className="text-xl font-bold">Order not found</h1>
      <p className="mt-2 text-sm text-muted-foreground">Check the order number and mobile number, then try again.</p>
      <Link href="/orders" className="mt-4 inline-block rounded-full bg-brand px-6 py-3 text-sm font-semibold text-brand-foreground">Track order</Link>
    </div>
  );
  const label = ORDER_STATUS_LABELS[order.status as OrderStatus] ?? order.status;
  const config = await loadStoreConfig();
  return (
    <div className="mx-auto max-w-xl px-4 py-8">
      <PurchaseTrack items={order.items.map((i) => ({ sku: i.sku, pricePoisha: i.price, qty: i.qty }))} currency={config.currency.code} ecomateConnected={config.ecomateConnected} />
      <div className="rounded-2xl bg-surface p-6 text-center">
        <p className="text-sm font-semibold uppercase tracking-widest text-accent">{label}</p>
        <h1 className="mt-2 text-2xl font-bold">
          {order.status === "delivered" || order.status === "completed"
            ? "Delivered — thank you!"
            : order.status === "cancelled"
              ? "This order was cancelled"
              : order.status === "returned"
                ? "This order was returned"
                : order.status === "refunded"
                  ? "This order was refunded"
                  : order.status === "shipped"
                    ? "Your order is on its way"
                    : `Thank you, ${order.customerName.split(" ")[0]}!`}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">Order <span className="font-bold text-foreground">{order.number}</span> · {label}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {["delivered", "completed", "cancelled", "returned", "refunded"].includes(order.status)
            ? "Need help with this order? Contact the store with your order number."
            : order.paymentMethod === "cod"
              ? `Please keep ${formatMoney(order.total)} ready for cash on delivery.`
              : "Your payment is being verified."}
        </p>
      </div>
      {(order.courierName || order.courierTrackingId || order.statusNote) && (
        <div className="mt-4 rounded-2xl bg-surface p-5 text-sm">
          <p className="font-bold">Delivery update</p>
          {order.courierName && <p className="mt-1 text-muted-foreground">Courier: <span className="font-medium text-foreground">{order.courierName}</span></p>}
          {order.courierTrackingId && <p className="mt-0.5 text-muted-foreground">Tracking ID: <span className="font-medium text-foreground">{order.courierTrackingId}</span></p>}
          {order.statusNote && <p className="mt-1 text-muted-foreground">{order.statusNote}</p>}
          {order.courierTrackingUrl && (
            <a href={order.courierTrackingUrl} target="_blank" rel="noopener noreferrer"
              className="mt-3 inline-block rounded-full bg-brand px-5 py-2 font-semibold text-brand-foreground">Track parcel</a>
          )}
        </div>
      )}
      <ul className="mt-6 space-y-3 text-sm">
        {order.items.map((i, idx) => (
          <li key={idx} className="flex justify-between gap-3">
            <span>{i.name} <span className="text-muted-foreground">{[i.size, i.colour].filter(Boolean).join(" · ")} × {i.qty}</span></span>
            <span className="font-medium">{formatMoney(i.price * i.qty)}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-4 space-y-1.5 border-t border-border pt-4 text-sm">
        <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatMoney(order.subtotal)}</dd></div>
        {order.discount > 0 && <div className="flex justify-between"><dt>Discount</dt><dd>−{formatMoney(order.discount)}</dd></div>}
        <div className="flex justify-between"><dt>Delivery</dt><dd>{order.deliveryCharge === 0 ? "Free" : formatMoney(order.deliveryCharge)}</dd></div>
        <div className="flex justify-between border-t border-border pt-2 font-bold"><dt>Total</dt><dd>{formatMoney(order.total)}</dd></div>
      </dl>
      <p className="mt-4 text-sm text-muted-foreground">Deliver to: {order.addressLine}{order.thana ? `, ${order.thana}` : ""}{order.district ? `, ${order.district}` : ""} · {order.phone}</p>
      <Link href="/shop" className="mt-6 block rounded-full bg-brand py-3 text-center text-sm font-semibold text-brand-foreground">Continue shopping</Link>
    </div>
  );
}
