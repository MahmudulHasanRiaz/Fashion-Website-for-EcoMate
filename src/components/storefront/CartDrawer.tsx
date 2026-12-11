"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { Minus, Plus, Trash2, X } from "lucide-react";
import { useCart } from "@/features/cart/CartProvider";
import { formatMoney } from "@/lib/money";
import { buttonClasses, iconButtonCls } from "@/components/ui/classes";
import { EmptyState } from "@/components/ui/empty-state";
import { FreeDeliveryProgress } from "./FreeDeliveryProgress";
import { qtyBtnCls, qtyCountCls } from "./recipes";

/** Bag drawer as a proper modal dialog: role/aria-modal, Esc, focus trap,
 *  scroll lock, slide-in animation (reduced-motion safe via tokens). */
export function CartDrawer() {
  const { items, subtotal, drawerOpen, setDrawerOpen, updateQty, remove, freeDeliveryMin, hydrated, currencySymbol } = useCart();
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!drawerOpen) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") { e.preventDefault(); setDrawerOpen(false); return; }
      if (e.key !== "Tab" || !panelRef.current) return;
      const focusables = [...panelRef.current.querySelectorAll<HTMLElement>(
        "button:not(:disabled), [href], input, select, textarea, [tabindex]:not([tabindex='-1'])")];
      if (!focusables.length) return;
      const first = focusables[0]!; const last = focusables[focusables.length - 1]!;
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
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
      <button aria-label="Close bag" tabIndex={-1} className="animate-fade absolute inset-0 bg-black/55" onClick={() => setDrawerOpen(false)} />
      <aside ref={panelRef} role="dialog" aria-modal="true" aria-label="Shopping bag"
        className="animate-drawer absolute right-0 top-0 flex h-dvh w-[min(92vw,24rem)] flex-col bg-background shadow-lg">
        <div className="flex shrink-0 items-center justify-between border-b border-border px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
          <h2 className="text-lg font-bold tabular-nums">Your bag ({items.length})</h2>
          <button data-autofocus aria-label="Close" onClick={() => setDrawerOpen(false)} className={iconButtonCls}><X size={18} /></button>
        </div>
        {items.length > 0 && freeDeliveryMin > 0 ? (
          <div className="border-b border-border px-4 py-3"><FreeDeliveryProgress subtotal={subtotal} freeDeliveryMin={freeDeliveryMin} /></div>
        ) : null}
        <div className="flex-1 overflow-y-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {!hydrated ? (
            <p role="status" className="py-8 text-center text-sm text-muted-foreground">Loading your bag…</p>
          ) : items.length === 0 ? (
            <EmptyState title="Your bag is empty" body="Add something you love and it will show up here."
              actionHref="/shop" actionLabel="Start shopping" />
          ) : items.map((i) => (
            <div key={i.variantId} className="flex gap-3 border-b border-border py-3 last:border-b-0">
              {i.image ? <img src={i.image} alt="" className="product-image w-16 rounded-md object-cover" /> : <div className="product-image w-16 rounded-md bg-surface" />}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{i.name}</p>
                <p className="text-xs text-muted-foreground">{[i.size, i.colour].filter(Boolean).join(" · ")}</p>
                <p className="mt-1 text-sm font-bold tabular-nums">{formatMoney(i.price * i.qty, currencySymbol)}
                  {i.qty > 1 ? <span className="ml-1 font-normal text-muted-foreground">({formatMoney(i.price, currencySymbol)} each)</span> : null}</p>
                <div className="mt-2 flex items-center gap-2">
                  <button aria-label={`Decrease quantity of ${i.name}`} onClick={() => updateQty(i.variantId, i.qty - 1)} className={qtyBtnCls}><Minus size={16} /></button>
                  <span className={qtyCountCls} aria-label={`Quantity ${i.qty}`}>{i.qty}</span>
                  <button aria-label={`Increase quantity of ${i.name}`} onClick={() => updateQty(i.variantId, i.qty + 1)} className={qtyBtnCls}><Plus size={16} /></button>
                  <button aria-label={`Remove ${i.name} from bag`} onClick={() => remove(i.variantId)}
                    className="ml-auto grid h-11 w-11 place-items-center rounded-md text-muted-foreground transition-colors duration-(--motion-fast) hover:bg-danger-surface hover:text-danger focus-visible:outline-2 focus-visible:outline-ring"><Trash2 size={16} /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
        {items.length > 0 && (
          <div className="border-t border-border p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <p className="flex justify-between text-sm tabular-nums"><span>Subtotal</span><span className="font-bold">{formatMoney(subtotal, currencySymbol)}</span></p>
            <p className="mt-1 text-xs text-muted-foreground">Delivery charge calculated at checkout. Cash on delivery available.</p>
            <Link href="/checkout" onClick={() => setDrawerOpen(false)} className={buttonClasses("primary", "mt-3 w-full")}>Checkout</Link>
            <Link href="/cart" onClick={() => setDrawerOpen(false)}
              className="mt-1 flex min-h-11 items-center justify-center text-center text-sm font-medium underline hover:text-brand">View bag</Link>
          </div>
        )}
      </aside>
    </div>
  );
}
