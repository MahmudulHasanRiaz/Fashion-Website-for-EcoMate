"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, Info, MessageCircle, Trash2, Truck, X } from "lucide-react";
import { QtyStepper } from "./QtyStepper";
import { acquireScrollLock } from "@/lib/scroll-lock";
import { useCart } from "@/features/cart/CartProvider";
import { useSiteContent } from "./SiteContentProvider";
import { formatMoney } from "@/lib/money";
import { buttonClasses, iconButtonCls } from "@/components/ui/classes";
import { EmptyState } from "@/components/ui/empty-state";
import { FreeDeliveryProgress } from "./FreeDeliveryProgress";
import type { ShippingConfig } from "@/commerce/shipping";
import { deliverySummaryLines, whatsappHelpUrl } from "@/features/checkout/ux";
import { useUndoRemove } from "@/features/checkout/use-undo-remove";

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
  const panelRef = useRef<HTMLElement>(null);
  const [infoOpen, setInfoOpen] = useState(false);

  useEffect(() => {
    if (!drawerOpen) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const releaseScroll = acquireScrollLock();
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
      releaseScroll();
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
              title={content.emptyBagTitle}
              body={content.emptyBagBody || undefined}
              actionHref="/shop"
              actionLabel="Start shopping"
            />
          ) : (
            items.map((i) => (
              <div key={i.variantId} className="flex gap-3 border-b border-border py-2.5 last:border-b-0">
                <Link href={`/product/${i.slug}`} onClick={() => setDrawerOpen(false)}
                  aria-label={i.name}
                  className="product-image relative w-14 shrink-0 self-start overflow-hidden rounded-md bg-surface">
                  {i.image ? <img src={i.image} alt="" className="absolute inset-0 h-full w-full object-cover" /> : null}
                </Link>
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-start gap-2">
                    <Link href={`/product/${i.slug}`} onClick={() => setDrawerOpen(false)}
                      className="min-w-0 flex-1 text-sm font-medium leading-snug hover:underline">
                      <span className="line-clamp-2 [overflow-wrap:anywhere]">{i.name}</span>
                    </Link>
                    <p className="shrink-0 text-sm font-bold tabular-nums">{formatMoney(i.price * i.qty, currencySymbol)}</p>
                  </div>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                    <span className="[overflow-wrap:anywhere]">{[i.size ? `Size ${i.size}` : null, i.colour].filter(Boolean).join(" \u00b7 ")}</span>
                    <Link href={`/product/${i.slug}`} onClick={() => setDrawerOpen(false)}
                      className="inline-flex items-center py-0.5 font-semibold text-foreground underline underline-offset-2">Change</Link>
                    {i.qty > 1 ? <span className="tabular-nums">{formatMoney(i.price, currencySymbol)} each</span> : null}
                  </p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <QtyStepper name={i.name} qty={i.qty} onChange={(q) => updateQty(i.variantId, q)} />
                    <button aria-label={`Remove ${i.name} from bag`} onClick={() => removeWithUndo(i.variantId)}
                      className="ml-auto grid h-9 w-9 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-danger-surface hover:text-danger focus-visible:outline-2 focus-visible:outline-ring">
                      <Trash2 size={15} />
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
            {deliveryLines.length > 0 ? (
              <div className="mt-1.5">
                <button type="button" aria-expanded={infoOpen} aria-controls="bag-delivery-info"
                  onClick={() => setInfoOpen((v) => !v)}
                  className="flex min-h-10 w-full items-center gap-1.5 rounded-md text-left text-xs tabular-nums text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
                  <Truck size={13} aria-hidden className="shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{deliveryLines[0]}</span>
                  {deliveryLines.length > 1 ? (
                    <span className="flex shrink-0 items-center gap-0.5 font-semibold">
                      <Info size={13} aria-hidden /> Details
                      <ChevronDown size={13} aria-hidden className={`transition-transform ${infoOpen ? "rotate-180" : ""}`} />
                    </span>
                  ) : null}
                </button>
                {infoOpen && deliveryLines.length > 1 ? (
                  <ul id="bag-delivery-info" className="space-y-1 pb-1 pl-5 text-xs tabular-nums text-muted-foreground">
                    {deliveryLines.slice(1).map((line) => <li key={line}>{line}</li>)}
                    {!shipping && freeDeliveryMin > 0 && subtotal < freeDeliveryMin ? (
                      <li>Free delivery on orders over {formatMoney(freeDeliveryMin, currencySymbol)}</li>
                    ) : null}
                  </ul>
                ) : null}
              </div>
            ) : null}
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
