import Link from "next/link";
import { formatDhakaDate } from "@/lib/date";
import { getOrder, getOrderByNumber } from "@/server/orders/queries";
import {
  createOrderAccessToken, orderAccessClaimPath, orderAccessCookieName,
  verifyOrderAccessToken,
} from "@/server/orders/order-access";
import { cookies, headers } from "next/headers";
import { checkOrderLookupLimit } from "@/server/orders/order-lookup-limit";
import { deriveClientIp } from "@/server/rate-limit";
import { redirect } from "next/navigation";
import { ORDER_STATUS_LABELS, type OrderStatus } from "@/commerce/order-status";
import { formatMoney } from "@/lib/money";
import { loadStoreConfig } from "@/server/settings/load";
import { PurchaseTrack } from "@/components/storefront/PurchaseTrack";
import { buttonClasses } from "@/components/ui/classes";
import { Banknote, Check, MapPin, PackageCheck, PhoneCall, Truck } from "lucide-react";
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
  // Legacy links carried the phone in the URL: verify, then exchange a
  // fresh signed token for the httpOnly cookie (claim route) so neither
  // phone nor token ever sits in a pixel-visible page URL.
  if (phone && !t) {
    // Identical limit to POST /api/order-access (audit H1) — no oracle.
    const ip = deriveClientIp(await headers());
    if (!(await checkOrderLookupLimit(ip, phone.slice(0, 32))))
      redirect("/orders?error=rate-limited");
    const legacy = await getOrder(number, phone.slice(0, 32)).catch(() => null);
    if (legacy)
      redirect(orderAccessClaimPath(number, createOrderAccessToken(number, legacy.phone)));
  }
  // Token links (checkout/account) exchange via claim -> clean URL.
  if (t) redirect(orderAccessClaimPath(number, t));
  const cookieToken = (await cookies()).get(orderAccessCookieName(number))?.value ?? "";
  const candidate = cookieToken ? await getOrderByNumber(number).catch(() => null) : null;
  const order = candidate && verifyOrderAccessToken(number, candidate.phone, cookieToken)
    ? candidate : null;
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
  const terminal = ["delivered", "completed", "cancelled", "returned", "refunded"].includes(
    order.status,
  );
  const badTerminal = ["cancelled", "returned", "refunded"].includes(order.status);
  const itemCount = order.items.reduce((n, i) => n + i.qty, 0);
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
      <section className="rounded-lg border border-border bg-surface p-4 text-center sm:p-5">
        <span
          aria-hidden
          className={`mx-auto grid h-10 w-10 place-items-center rounded-full ${
            badTerminal ? "bg-danger-surface text-danger" : "bg-success-surface text-success"
          }`}
        >
          <PackageCheck size={20} />
        </span>
        <h1 className="mt-2.5 text-xl font-bold leading-snug [overflow-wrap:anywhere]">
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
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <CopyOrderNumber number={order.number} />
          <span className="inline-flex min-h-10 items-center rounded-md bg-surface-hover px-2.5 text-[13px] font-semibold">
            {label}
          </span>
        </div>
        {!terminal || estimate ? (
          <ul className="mx-auto mt-4 max-w-md divide-y divide-border border-t border-border text-left text-sm">
            {!terminal && order.paymentMethod === "cod" ? (
              <li className="flex items-center gap-2.5 py-2.5">
                <Banknote size={17} aria-hidden className="shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1">Keep ready for cash on delivery</span>
                <strong className="shrink-0 tabular-nums">
                  {formatMoney(order.total, config.currency.symbol)}
                </strong>
              </li>
            ) : !terminal ? (
              <li className="flex items-center gap-2.5 py-2.5">
                <Banknote size={17} aria-hidden className="shrink-0 text-muted-foreground" />
                <span>Your payment is being verified.</span>
              </li>
            ) : null}
            {awaitingConfirmation ? (
              <li className="flex items-start gap-2.5 py-2.5">
                <PhoneCall
                  size={17}
                  aria-hidden
                  className="mt-0.5 shrink-0 text-muted-foreground"
                />
                <span>
                  We will call <strong className="tabular-nums">{order.phone}</strong> to confirm —
                  please keep your phone reachable.
                </span>
              </li>
            ) : null}
            {estimate ? (
              <li className="flex items-start gap-2.5 py-2.5">
                <Truck size={17} aria-hidden className="mt-0.5 shrink-0 text-muted-foreground" />
                <span className="tabular-nums">{estimate}</span>
              </li>
            ) : null}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            Need help? Contact the store with your order number.
          </p>
        )}
      </section>
      {timeline.length > 0 && (
        <section aria-label="Order progress" className={`${cardCls} mt-3`}>
          <ol className="grid">
            {timeline.map((step, i) => (
              <li key={step.key} className="relative flex items-start gap-2.5 pb-3 last:pb-0">
                {i < timeline.length - 1 && (
                  <span
                    aria-hidden
                    className={`absolute left-[9px] top-5 h-[calc(100%-1rem)] w-0.5 ${step.state === "done" ? "bg-success" : "bg-border"}`}
                  />
                )}
                <span
                  aria-hidden
                  className={`z-10 grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${
                    step.state === "done"
                      ? "border-success bg-success text-success-foreground"
                      : step.state === "current"
                        ? "border-brand bg-brand text-brand-foreground"
                        : "border-border-strong bg-background text-muted-foreground"
                  }`}
                >
                  {step.state === "done" ? (
                    <Check size={12} />
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full bg-current" />
                  )}
                </span>
                <span
                  className={`flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 text-sm leading-5 ${step.state === "upcoming" ? "text-muted-foreground" : "font-semibold"}`}
                >
                  {step.label}
                  {step.state === "current" && order.status === "on_hold" ? (
                    <span className="w-full text-[13px] font-normal text-warning">
                      On hold — we will contact you if anything is needed.
                    </span>
                  ) : null}
                  {i === 0 ? (
                    <span className="ml-auto text-xs font-normal tabular-nums text-muted-foreground">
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
        <div className={`${cardCls} mt-3 text-sm`}>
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
      <section aria-label="Order summary" className={`${cardCls} mt-3`}>
        <h2 className="text-sm font-bold">
          Items{" "}
          <span className="font-medium tabular-nums text-muted-foreground">({itemCount})</span>
        </h2>
        <ul className="mt-2.5 space-y-2.5 text-sm">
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
        <dl className="mt-3 space-y-1.5 border-t border-border pt-3 text-sm tabular-nums">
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
        <p className="mt-3 flex items-start gap-2 border-t border-border pt-3 text-sm tabular-nums text-muted-foreground [overflow-wrap:anywhere]">
          <MapPin size={16} aria-hidden className="mt-0.5 shrink-0" />
          <span>
            {order.customerName} · {order.addressLine}
            {order.thana ? `, ${order.thana}` : ""}
            {order.district ? `, ${order.district}` : ""} · {order.phone}
          </span>
        </p>
      </section>
      {!signedIn && !["cancelled", "returned", "refunded"].includes(order.status) ? (
        <div className={`${cardCls} mt-3 text-sm`}>
          <p className="font-bold">Save your details for next time</p>
          <p className="mt-0.5 text-muted-foreground">
            Track orders and check out faster with this mobile number.
          </p>
          <Link href="/account" className={buttonClasses("outline", "mt-2.5")}>
            Create account / sign in
          </Link>
        </div>
      ) : null}
      <div className="mt-4 grid gap-2">
        <div className="grid grid-cols-2 gap-2">
          <Link href="/shop" className={buttonClasses("primary", "w-full px-2")}>
            Continue shopping
          </Link>
          <Link href="/orders" className={buttonClasses("outline", "w-full px-2")}>
            Track order
          </Link>
        </div>
        <div className="flex flex-wrap justify-center gap-x-4">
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
