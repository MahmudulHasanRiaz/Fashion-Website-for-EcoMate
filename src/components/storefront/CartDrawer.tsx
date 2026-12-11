"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { MessageCircle, Minus, Plus, Trash2, Truck, X } from "lucide-react";
import { useCart } from "@/features/cart/CartProvider";
import { formatMoney } from "@/lib/money";
import { buttonClasses, iconButtonCls } from "@/components/ui/classes";
import { EmptyState } from "@/components/ui/empty-state";
import { FreeDeliveryProgress } from "./FreeDeliveryProgress";
import type { ShippingConfig } from "@/commerce/shipping";
import { deliverySummaryLines, whatsappHelpUrl } from "@/features/checkout/ux";
import { useUndoRemove } from "@/features/checkout/use-undo-remove";
import { qtyBtnCls, qtyCountCls } from "./recipes";

/** Bag drawer as a proper modal dialog: role/aria-modal, Esc, focus trap,
 *  scroll lock, slide-in animation (reduced-motion safe via tokens). */
export interface CartDrawerProps {
  /** Settings-derived delivery/COD/WhatsApp info. Layout should pass these
   *  from loadStoreConfig(); without them the drawer falls back to the
   *  free-delivery threshold already in cart context. */
  shipping?: ShippingConfig;
  codEnabled?: boolean;
  storePhone?: string;
}
export function CartDrawer({ shipping, codEnabled, storePhone }: CartDrawerProps = {}) {
  const {
    items,
    subtotal,
    drawerOpen,
    setDrawerOpen,
    updateQty,
    remove,
    add,
    freeDeliveryMin,
    hydrated,
    currencySymbol,
  } = useCart();
  const { removed, removeWithUndo, undo, dismiss } = useUndoRemove(items, remove, add);
  const units = items.reduce((n, i) => n + i.qty, 0);
  const deliveryLines = deliverySummaryLines(shipping, {
    codEnabled,
    format: (poisha) => formatMoney(poisha, currencySymbol),
  });
  const whatsapp = whatsappHelpUrl(
    storePhone,
    `Hi, I need help with my bag (${units} item${units === 1 ? "" : "s"}, subtotal ${formatMoney(subtotal, currencySymbol)})`,
  );
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!drawerOpen) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        setDrawerOpen(false);
        return;
      }
      if (e.key !== "Tab" || !panelRef.current) return;
      const focusables = [
        ...panelRef.current.querySelectorAll<HTMLElement>(
          "button:not(:disabled), [href], input, select, textarea, [tabindex]:not([tabindex='-1'])",
        ),
      ];
      if (!focusables.length) return;
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKey);
      previouslyFocused?.focus?.();
    };
  }, [drawerOpen, setDrawerOpen]);

  if (!drawerOpen) return null;
  return (
    <div className="fixed inset-0 z-(--z-drawer)">
      <button
        aria-label="Close bag"
        tabIndex={-1}
        className="animate-fade absolute inset-0 bg-black/55"
        onClick={() => setDrawerOpen(false)}
      />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Shopping bag"
        className="animate-drawer absolute right-0 top-0 flex h-dvh w-[min(92vw,24rem)] flex-col bg-background shadow-lg"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-border px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
          <h2 className="text-base font-bold tabular-nums">Your bag ({units})</h2>
          <button
            data-autofocus
            aria-label="Close"
            onClick={() => setDrawerOpen(false)}
            className={iconButtonCls}
          >
            <X size={18} />
          </button>
        </div>
        {items.length > 0 && freeDeliveryMin > 0 ? (
          <div className="border-b border-border px-4 py-3">
            <FreeDeliveryProgress subtotal={subtotal} freeDeliveryMin={freeDeliveryMin} />
          </div>
        ) : null}
        <div className="flex-1 overflow-y-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {!hydrated ? (
            <p role="status" className="py-8 text-center text-sm text-muted-foreground">
              Loading your bag…
            </p>
          ) : items.length === 0 ? (
            <EmptyState
              title="Your bag is empty"
              body="Add something you love and it will show up here."
              actionHref="/shop"
              actionLabel="Start shopping"
            />
          ) : (
            items.map((i) => (
              <div
                key={i.variantId}
                className="flex gap-3 border-b border-border py-3 last:border-b-0"
              >
                <Link
                  href={`/product/${i.slug}`}
                  onClick={() => setDrawerOpen(false)}
                  aria-label={i.name}
                  className="product-image relative w-16 shrink-0 overflow-hidden rounded-md bg-surface"
                >
                  {i.image ? (
                    <img
                      src={i.image}
                      alt=""
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                  ) : null}
                </Link>
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/product/${i.slug}`}
                    onClick={() => setDrawerOpen(false)}
                    className="block text-sm font-medium leading-snug hover:underline"
                  >
                    <span className="line-clamp-2 [overflow-wrap:anywhere]">{i.name}</span>
                  </Link>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                    <span>
                      {[i.size ? `Size ${i.size}` : null, i.colour].filter(Boolean).join(" · ") ||
                        i.sku}
                    </span>
                    <Link
                      href={`/product/${i.slug}`}
                      onClick={() => setDrawerOpen(false)}
                      className="inline-flex min-h-8 items-center font-semibold text-foreground underline underline-offset-2"
                    >
                      Change
                    </Link>
                  </p>
                  <p className="mt-1 text-sm font-bold tabular-nums">
                    {formatMoney(i.price * i.qty, currencySymbol)}
                    {i.qty > 1 ? (
                      <span className="ml-1 font-normal text-muted-foreground">
                        ({formatMoney(i.price, currencySymbol)} each)
                      </span>
                    ) : null}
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
            ))
          )}
        </div>
        {removed ? (
          <div
            role="status"
            className="flex items-center gap-2 border-t border-border bg-surface px-4 py-2 text-sm"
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
        {items.length > 0 && (
          <div className="border-t border-border p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <p className="flex justify-between text-sm tabular-nums">
              <span>Subtotal</span>
              <span className="font-bold">{formatMoney(subtotal, currencySymbol)}</span>
            </p>
            <ul className="mt-2 space-y-1 text-xs tabular-nums text-muted-foreground">
              {deliveryLines.map((line) => (
                <li key={line} className="flex items-start gap-1.5">
                  <Truck size={13} aria-hidden className="mt-0.5 shrink-0" />
                  <span>{line}</span>
                </li>
              ))}
              {!shipping && freeDeliveryMin > 0 && subtotal < freeDeliveryMin ? (
                <li className="flex items-start gap-1.5">
                  <Truck size={13} aria-hidden className="mt-0.5 shrink-0" />
                  <span>
                    Free delivery on orders over {formatMoney(freeDeliveryMin, currencySymbol)}
                  </span>
                </li>
              ) : null}
            </ul>
            <Link
              href="/checkout"
              onClick={() => setDrawerOpen(false)}
              className={buttonClasses("primary", "mt-3 w-full")}
            >
              Checkout
            </Link>
            <div className="mt-1 flex flex-wrap items-center justify-center gap-x-4">
              <Link
                href="/cart"
                onClick={() => setDrawerOpen(false)}
                className="flex min-h-11 items-center text-sm font-medium underline underline-offset-2 hover:text-brand"
              >
                View bag
              </Link>
              {whatsapp ? (
                <a
                  href={whatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-11 items-center gap-1.5 text-sm font-semibold underline underline-offset-2"
                >
                  <MessageCircle size={15} aria-hidden /> WhatsApp help
                </a>
              ) : null}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
