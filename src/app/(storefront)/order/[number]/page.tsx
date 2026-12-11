import Link from "next/link";
import { formatDhakaDate } from "@/lib/date";
import { getOrder, getOrderByNumber } from "@/server/orders/queries";
import { createOrderAccessToken, verifyOrderAccessToken } from "@/server/orders/order-access";
import { redirect } from "next/navigation";
import { ORDER_STATUS_LABELS, type OrderStatus } from "@/commerce/order-status";
import { formatMoney } from "@/lib/money";
import { loadStoreConfig } from "@/server/settings/load";
import { PurchaseTrack } from "@/components/storefront/PurchaseTrack";
import { buttonClasses } from "@/components/ui/classes";
import { Check } from "lucide-react";
import { orderTimeline } from "@/features/orders/timeline";
import { orderEtaText } from "@/features/checkout/ux";
import { CopyOrderNumber } from "@/features/checkout/CopyOrderNumber";
import { getSession } from "@/server/auth/session";
import { normalizePhone } from "@/lib/phone";
import { cardCls, containerTransactional } from "@/components/storefront/recipes";
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  return { title: `Order ${number}`, robots: { index: false, follow: false } };
}
export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ number: string }>;
  searchParams: Promise<{ phone?: string; t?: string }>;
}) {
  const { number } = await params;
  const { phone = "", t = "" } = await searchParams;
  // Legacy links carried the phone in the URL: verify, then redirect to
  // the signed-token URL so the phone leaves history/pixel URLs.
  if (phone && !t) {
    const legacy = await getOrder(number, phone).catch(() => null);
    if (legacy)
      redirect(
        `/order/${encodeURIComponent(number)}?t=${createOrderAccessToken(number, legacy.phone)}`,
      );
  }
  const candidate = t ? await getOrderByNumber(number).catch(() => null) : null;
  const order = candidate && verifyOrderAccessToken(number, candidate.phone, t) ? candidate : null;
  if (!order)
    return (
      <div className={`${containerTransactional} py-16 text-center`}>
        <h1 className="font-bold">Order not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Check the order number and mobile number, then try again.
        </p>
        <Link href="/orders" className={buttonClasses("primary", "mt-4")}>
          Track order
        </Link>
      </div>
    );
  const label = ORDER_STATUS_LABELS[order.status as OrderStatus] ?? order.status;
  const config = await loadStoreConfig();
  const timeline = orderTimeline(order.status);
  const estimate = orderEtaText(order.status, order.district, order.createdAt, config.shipping);
  const signedIn = Boolean(await getSession().catch(() => null));
  const awaitingConfirmation = ["pending", "on_hold"].includes(order.status);
  const whatsapp = config.storePhone
    ? `https://wa.me/${normalizePhone(config.storePhone).replace("+", "")}?text=${encodeURIComponent(`Hi, I need help with order ${order.number}`)}`
    : null;
  return (
    <div className={`${containerTransactional} py-6 sm:py-8`}>
      <PurchaseTrack
        orderNumber={order.number}
        status={order.status}
        totalPoisha={order.total}
        deliveryPoisha={order.deliveryCharge}
        coupon={order.couponCode}
        items={order.items.map((i) => ({
          sku: i.sku,
          name: i.name,
          pricePoisha: i.price,
          qty: i.qty,
        }))}
        currency={config.currency.code}
        ecomateConnected={config.ecomateConnected}
        purchaseOwner={order.purchaseOwner}
      />
      <div className="rounded-lg bg-surface p-4 text-center sm:p-5">
        <p className="text-sm font-semibold uppercase tracking-widest text-accent">{label}</p>
        <h1 className="mt-1.5 text-xl font-bold leading-snug">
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
        <p className="mt-2 text-sm text-muted-foreground [overflow-wrap:anywhere]">
          Order <span className="font-bold tabular-nums text-foreground">{order.number}</span> ·{" "}
          {label}
        </p>
        <div className="mt-3 flex justify-center">
          <CopyOrderNumber number={order.number} />
        </div>
        <p className="mt-3 text-sm tabular-nums text-muted-foreground">
          {["delivered", "completed", "cancelled", "returned", "refunded"].includes(order.status)
            ? "Need help with this order? Contact the store with your order number."
            : order.paymentMethod === "cod"
              ? `Please keep ${formatMoney(order.total, config.currency.symbol)} ready for cash on delivery.`
              : "Your payment is being verified."}
        </p>
        {awaitingConfirmation ? (
          <p className="mx-auto mt-3 max-w-md rounded-md border border-border bg-background px-3.5 py-3 text-sm font-medium">
            We will call <span className="font-bold tabular-nums">{order.phone}</span> to confirm
            your order — please keep your phone reachable. Delivery starts after confirmation.
          </p>
        ) : null}
        {estimate ? <p className="mt-3 text-sm font-medium tabular-nums">{estimate}</p> : null}
      </div>
      {timeline.length > 0 && (
        <section aria-label="Order progress" className={`${cardCls} mt-4`}>
          <ol className="grid">
            {timeline.map((step, i) => (
              <li key={step.key} className="relative flex gap-3 pb-4 last:pb-0">
                {i < timeline.length - 1 && (
                  <span
                    aria-hidden
                    className={`absolute left-[11px] top-6 h-[calc(100%-1.25rem)] w-0.5 ${step.state === "done" ? "bg-success" : "bg-border"}`}
                  />
                )}
                <span
                  aria-hidden
                  className={`z-10 grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 ${
                    step.state === "done"
                      ? "border-success bg-success text-success-foreground"
                      : step.state === "current"
                        ? "border-brand bg-brand text-brand-foreground"
                        : "border-border-strong bg-background text-muted-foreground"
                  }`}
                >
                  {step.state === "done" ? (
                    <Check size={14} />
                  ) : (
                    <span className="h-2 w-2 rounded-full bg-current" />
                  )}
                </span>
                <span
                  className={step.state === "upcoming" ? "text-muted-foreground" : "font-semibold"}
                >
                  {step.label}
                  {step.state === "current" && order.status === "on_hold" ? (
                    <span className="block text-sm font-normal text-warning">
                      On hold — we will contact you if anything is needed.
                    </span>
                  ) : null}
                  {i === 0 ? (
                    <span className="block text-xs font-normal tabular-nums text-muted-foreground">
                      {formatDhakaDate(order.createdAt)}
                    </span>
                  ) : null}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {(order.courierName || order.courierTrackingId || order.statusNote) && (
        <div className={`${cardCls} mt-4 text-sm`}>
          <p className="font-bold">Delivery update</p>
          {order.courierName && (
            <p className="mt-1 text-muted-foreground">
              Courier: <span className="font-medium text-foreground">{order.courierName}</span>
            </p>
          )}
          {order.courierTrackingId && (
            <p className="mt-0.5 text-muted-foreground [overflow-wrap:anywhere]">
              Tracking ID:{" "}
              <span className="font-medium tabular-nums text-foreground">
                {order.courierTrackingId}
              </span>
            </p>
          )}
          {order.statusNote && <p className="mt-1 text-muted-foreground">{order.statusNote}</p>}
          {order.courierTrackingUrl && (
            <a
              href={order.courierTrackingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClasses("primary", "mt-3")}
            >
              Track parcel
            </a>
          )}
        </div>
      )}
      <ul className="mt-6 space-y-3 text-sm">
        {order.items.map((i, idx) => (
          <li key={idx} className="flex items-center gap-3">
            {i.image ? (
              <img
                src={i.image}
                alt=""
                className="product-image w-12 shrink-0 rounded-md object-cover"
              />
            ) : (
              <span aria-hidden className="product-image w-12 shrink-0 rounded-md bg-surface" />
            )}
            <span className="min-w-0 flex-1">
              {i.slug ? (
                <Link href={`/product/${i.slug}`} className="font-medium hover:underline">
                  {i.name}
                </Link>
              ) : (
                <span className="font-medium">{i.name}</span>
              )}
              <span className="block tabular-nums text-muted-foreground">
                {[i.size, i.colour].filter(Boolean).join(" · ")} × {i.qty}
              </span>
            </span>
            <span className="shrink-0 font-medium tabular-nums">
              {formatMoney(i.price * i.qty, config.currency.symbol)}
            </span>
          </li>
        ))}
      </ul>
      <dl className="mt-4 space-y-1.5 border-t border-border pt-4 text-sm tabular-nums">
        <div className="flex justify-between">
          <dt>Subtotal</dt>
          <dd>{formatMoney(order.subtotal, config.currency.symbol)}</dd>
        </div>
        {order.discount > 0 && (
          <div className="flex justify-between">
            <dt>Discount</dt>
            <dd>−{formatMoney(order.discount, config.currency.symbol)}</dd>
          </div>
        )}
        <div className="flex justify-between">
          <dt>Delivery</dt>
          <dd>
            {order.deliveryCharge === 0
              ? "Free"
              : formatMoney(order.deliveryCharge, config.currency.symbol)}
          </dd>
        </div>
        <div className="flex justify-between border-t border-border pt-2 font-bold">
          <dt>Total</dt>
          <dd>{formatMoney(order.total, config.currency.symbol)}</dd>
        </div>
      </dl>
      <p className="mt-4 text-sm tabular-nums text-muted-foreground [overflow-wrap:anywhere]">
        Deliver to: {order.addressLine}
        {order.thana ? `, ${order.thana}` : ""}
        {order.district ? `, ${order.district}` : ""} · {order.phone}
      </p>
      {!signedIn && !["cancelled", "returned", "refunded"].includes(order.status) ? (
        <div className={`${cardCls} mt-6 text-sm`}>
          <p className="font-bold">Save your details for next time</p>
          <p className="mt-1 text-muted-foreground">
            Create an account with this mobile number to track orders and check out faster — your
            name and address will be prefilled.
          </p>
          <Link href="/account" className={buttonClasses("outline", "mt-3")}>
            Create account / sign in
          </Link>
        </div>
      ) : null}
      <div className="mt-6 grid gap-2">
        <Link href="/shop" className={buttonClasses("primary", "w-full")}>
          Continue shopping
        </Link>
        <div className="flex flex-wrap justify-center gap-x-5">
          {whatsapp ? (
            <a
              href={whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center text-sm font-semibold underline"
            >
              WhatsApp us about this order
            </a>
          ) : null}
          <Link
            href="/contact"
            className="inline-flex min-h-11 items-center text-sm font-semibold underline"
          >
            Contact us
          </Link>
          <Link
            href="/pages/returns-and-refunds"
            className="inline-flex min-h-11 items-center text-sm font-semibold underline"
          >
            Exchange &amp; returns
          </Link>
        </div>
      </div>
    </div>
  );
}
