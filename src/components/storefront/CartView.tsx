"use client";
import Link from "next/link";
import { MessageCircle, Minus, Plus, Trash2, Truck, X } from "lucide-react";
import { useCart } from "@/features/cart/CartProvider";
import { useSiteContent } from "./SiteContentProvider";
import { formatMoney } from "@/lib/money";
import { buttonClasses } from "@/components/ui/classes";
import { EmptyState } from "@/components/ui/empty-state";
import { FreeDeliveryProgress } from "./FreeDeliveryProgress";
import { qtyBtnCls, qtyCountCls, summaryCls } from "./recipes";
import { Skeleton } from "@/components/ui/skeleton";
import type { ShippingConfig } from "@/commerce/shipping";
import { deliverySummaryLines, whatsappHelpUrl } from "@/features/checkout/ux";
import { useUndoRemove } from "@/features/checkout/use-undo-remove";

export function CartView({
  codEnabled,
  shipping,
  storePhone,
}: {
  codEnabled: boolean;
  shipping?: ShippingConfig;
  storePhone?: string;
}) {
  const { items, subtotal, updateQty, remove, add, freeDeliveryMin, hydrated, currencySymbol } =
    useCart();
  const { removed, removeWithUndo, undo, dismiss } = useUndoRemove(items, remove, add);
  const units = items.reduce((n, i) => n + i.qty, 0);
  const content = useSiteContent();
  const deliveryLines = deliverySummaryLines(shipping, {
    codEnabled,
    format: (poisha) => formatMoney(poisha, currencySymbol),
    content,
  });
  const whatsapp = whatsappHelpUrl(
    storePhone,
    `Hi, I need help with my bag (${units} item${units === 1 ? "" : "s"}, subtotal ${formatMoney(subtotal, currencySymbol)})`,
  );
  if (!hydrated) {
    return (
      <div className="mt-6 space-y-3" role="status" aria-label="Loading your bag">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-24 rounded-lg" />
        ))}
      </div>
    );
  }
  if (items.length === 0) {
    return (
      <div className="mt-6">
        <EmptyState
          title={content.emptyBagTitle}
          body={content.emptyBagBody || undefined}
          actionHref="/shop"
          actionLabel="Start shopping"
        />
      </div>
    );
  }
  return (
    <div className="mt-4 grid items-start gap-5 pb-24 lg:grid-cols-[1fr_360px] lg:gap-8 lg:pb-0">
      <div>
        {removed ? (
          <div
            role="status"
            className="mb-3 flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-1.5 text-sm"
          >
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              Removed <strong>{removed.name}</strong>
            </span>
            <button
              onClick={undo}
              className="min-h-11 shrink-0 px-2 font-bold underline underline-offset-2"
            >
              Undo
            </button>
            <button
              aria-label="Dismiss"
              onClick={dismiss}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-md hover:bg-surface-hover"
            >
              <X size={16} />
            </button>
          </div>
        ) : null}
        {items.map((i) => (
          <div key={i.variantId} className="flex gap-3 border-b border-border py-3">
            <Link
              href={`/product/${i.slug}`}
              aria-label={i.name}
              className="product-image relative w-[72px] shrink-0 overflow-hidden rounded-md bg-surface"
            >
              {i.image ? (
                <img src={i.image} alt="" className="absolute inset-0 h-full w-full object-cover" />
              ) : null}
            </Link>
            <div className="min-w-0 flex-1">
              <Link
                href={`/product/${i.slug}`}
                className="block py-0.5 font-medium leading-snug hover:underline"
              >
                <span className="line-clamp-2">{i.name}</span>
              </Link>
              <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground [overflow-wrap:anywhere]">
                <span>
                  {[i.size ? `Size ${i.size}` : null, i.colour, i.sku ? `SKU ${i.sku}` : null].filter(Boolean).join(" · ")}
                </span>
                <Link
                  href={`/product/${i.slug}`}
                  className="inline-flex min-h-10 items-center font-semibold text-foreground underline underline-offset-2"
                >
                  Change size / colour
                </Link>
              </p>
              <p className="mt-1 text-sm tabular-nums text-muted-foreground">
                {formatMoney(i.price, currencySymbol)} each ·{" "}
                <span className="font-bold text-foreground">
                  {formatMoney(i.price * i.qty, currencySymbol)}
                </span>
              </p>
              <div className="mt-2 flex items-center gap-2">
                <button
                  aria-label={`Decrease quantity of ${i.name}`}
                  onClick={() => updateQty(i.variantId, i.qty - 1)}
                  className={qtyBtnCls}
                >
                  <Minus size={16} />
                </button>
                <span className={qtyCountCls} aria-label={`Quantity ${i.qty}`}>
                  {i.qty}
                </span>
                <button
                  aria-label={`Increase quantity of ${i.name}`}
                  disabled={i.qty >= 99}
                  onClick={() => updateQty(i.variantId, Math.min(99, i.qty + 1))}
                  className={qtyBtnCls}
                >
                  <Plus size={16} />
                </button>
                <button
                  aria-label={`Remove ${i.name} from bag`}
                  onClick={() => removeWithUndo(i.variantId)}
                  className="ml-auto grid h-11 w-11 place-items-center rounded-md text-muted-foreground transition-colors duration-(--motion-fast) hover:bg-danger-surface hover:text-danger focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          </div>
        ))}
        <Link
          href="/shop"
          className="inline-flex min-h-11 items-center text-sm font-semibold underline"
        >
          Continue shopping
        </Link>
      </div>
      <aside className={summaryCls} aria-label="Order summary">
        <h2 className="text-base font-bold">Summary</h2>
        <div className="mt-4">
          <FreeDeliveryProgress subtotal={subtotal} freeDeliveryMin={freeDeliveryMin} />
        </div>
        <dl className="mt-4 space-y-2 tabular-nums">
          <div className="flex justify-between">
            <dt>Subtotal</dt>
            <dd className="font-bold">{formatMoney(subtotal, currencySymbol)}</dd>
          </div>
          <div className="flex justify-between text-muted-foreground">
            <dt>Delivery</dt>
            <dd className="text-right">
              {freeDeliveryMin > 0 && subtotal >= freeDeliveryMin
                ? "Free"
                : "Confirmed at checkout"}
            </dd>
          </div>
        </dl>
        <ul className="mt-3 space-y-1.5 border-t border-border pt-3 text-xs tabular-nums text-muted-foreground">
          {deliveryLines.map((line) => (
            <li key={line} className="flex items-start gap-1.5">
              <Truck size={13} aria-hidden className="mt-0.5 shrink-0" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
        <div className="mt-5 hidden lg:block">
          <Link href="/checkout" className={buttonClasses("primary", "w-full")}>
            Checkout
          </Link>
        </div>
        {whatsapp ? (
          <a
            href={whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 flex min-h-11 items-center justify-center gap-1.5 text-sm font-semibold underline underline-offset-2"
          >
            <MessageCircle size={15} aria-hidden /> WhatsApp help with this bag
          </a>
        ) : null}
      </aside>
      {/* Sticky mobile checkout — subtotal always in reach. */}
      <div className="fixed inset-x-0 bottom-(--bottom-nav-h) z-(--z-sticky) border-t border-border bg-background/95 px-4 py-2.5 backdrop-blur lg:hidden print:hidden">
        <div className="mx-auto flex max-w-7xl items-center gap-3">
          <p className="min-w-0">
            <span className="block text-xs text-muted-foreground">
              Subtotal · {units} item{units === 1 ? "" : "s"}
            </span>
            <span className="block font-bold leading-tight tabular-nums">
              {formatMoney(subtotal, currencySymbol)}
            </span>
          </p>
          <Link href="/checkout" className={buttonClasses("primary", "min-w-0 flex-1")}>
            Checkout
          </Link>
        </div>
      </div>
    </div>
  );
}
