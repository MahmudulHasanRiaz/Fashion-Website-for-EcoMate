"use client";
import Link from "next/link";
import { Minus, Plus, Trash2, X } from "lucide-react";
import { useCart } from "@/features/cart/CartProvider";
import { formatMoney } from "@/lib/money";
export function CartDrawer() {
  const { items, subtotal, drawerOpen, setDrawerOpen, updateQty, remove } = useCart();
  if (!drawerOpen) return null;
  return (
    <div className="fixed inset-0 z-50">
      <button aria-label="Close bag" className="absolute inset-0 bg-black/50" onClick={() => setDrawerOpen(false)} />
      <aside className="absolute right-0 top-0 flex h-full w-full max-w-sm flex-col bg-background shadow-xl">
        <div className="flex items-center justify-between border-b border-border p-4">
          <h2 className="font-bold">Your bag ({items.length})</h2>
          <button aria-label="Close" onClick={() => setDrawerOpen(false)} className="grid min-h-11 min-w-11 place-items-center rounded-full hover:bg-surface focus-visible:outline-2 focus-visible:outline-brand"><X size={19} /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          {items.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-muted-foreground">Your bag is empty.</p>
              <Link href="/shop" onClick={() => setDrawerOpen(false)}
                className="mt-4 inline-flex min-h-11 items-center rounded-full bg-brand px-6 py-3 text-sm font-semibold text-brand-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                Start shopping
              </Link>
            </div>
          ) : items.map((i) => (
            <div key={i.variantId} className="mb-4 flex gap-3">
              {i.image ? <img src={i.image} alt="" className="h-20 w-16 rounded-md object-cover" /> : <div className="h-20 w-16 rounded-md bg-surface" />}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{i.name}</p>
                <p className="text-xs text-muted-foreground">{[i.size, i.colour].filter(Boolean).join(" · ")}</p>
                <p className="mt-1 text-sm font-bold">{formatMoney(i.price)}</p>
                <div className="mt-2 flex items-center gap-2">
                  <button aria-label="Decrease" onClick={() => updateQty(i.variantId, i.qty - 1)} className="grid min-h-11 min-w-11 place-items-center rounded-full border border-border focus-visible:outline-2 focus-visible:outline-brand"><Minus size={14} /></button>
                  <span className="text-sm font-medium">{i.qty}</span>
                  <button aria-label="Increase" onClick={() => updateQty(i.variantId, i.qty + 1)} className="grid min-h-11 min-w-11 place-items-center rounded-full border border-border focus-visible:outline-2 focus-visible:outline-brand"><Plus size={14} /></button>
                  <button aria-label="Remove" onClick={() => remove(i.variantId)} className="ml-auto grid min-h-11 min-w-11 place-items-center rounded-full text-muted-foreground focus-visible:outline-2 focus-visible:outline-brand"><Trash2 size={16} /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
        {items.length > 0 && (
          <div className="border-t border-border p-4">
            <p className="flex justify-between text-sm"><span>Subtotal</span><span className="font-bold">{formatMoney(subtotal)}</span></p>
            <Link href="/checkout" onClick={() => setDrawerOpen(false)} className="mt-3 flex min-h-11 items-center justify-center rounded-full bg-brand py-3 text-center text-sm font-semibold text-brand-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Checkout</Link>
            <Link href="/cart" onClick={() => setDrawerOpen(false)} className="mt-1 flex min-h-11 items-center justify-center text-center text-sm font-medium underline">View bag</Link>
          </div>
        )}
      </aside>
    </div>
  );
}
