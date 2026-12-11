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
          <button aria-label="Close" onClick={() => setDrawerOpen(false)} className="rounded-full p-1.5 hover:bg-surface"><X size={19} /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          {items.length === 0 ? <p className="text-sm text-muted-foreground">Your bag is empty.</p> : items.map((i) => (
            <div key={i.variantId} className="mb-4 flex gap-3">
              {i.image ? <img src={i.image} alt="" className="h-20 w-16 rounded-md object-cover" /> : <div className="h-20 w-16 rounded-md bg-surface" />}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{i.name}</p>
                <p className="text-xs text-muted-foreground">{[i.size, i.colour].filter(Boolean).join(" · ")}</p>
                <p className="mt-1 text-sm font-bold">{formatMoney(i.price)}</p>
                <div className="mt-2 flex items-center gap-2">
                  <button aria-label="Decrease" onClick={() => updateQty(i.variantId, i.qty - 1)} className="rounded-full border border-border p-1"><Minus size={13} /></button>
                  <span className="text-sm font-medium">{i.qty}</span>
                  <button aria-label="Increase" onClick={() => updateQty(i.variantId, i.qty + 1)} className="rounded-full border border-border p-1"><Plus size={13} /></button>
                  <button aria-label="Remove" onClick={() => remove(i.variantId)} className="ml-auto text-muted-foreground"><Trash2 size={15} /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
        {items.length > 0 && (
          <div className="border-t border-border p-4">
            <p className="flex justify-between text-sm"><span>Subtotal</span><span className="font-bold">{formatMoney(subtotal)}</span></p>
            <Link href="/checkout" onClick={() => setDrawerOpen(false)} className="mt-3 block rounded-full bg-brand py-3 text-center text-sm font-semibold text-brand-foreground">Checkout</Link>
            <Link href="/cart" onClick={() => setDrawerOpen(false)} className="mt-2 block text-center text-sm font-medium underline">View bag</Link>
          </div>
        )}
      </aside>
    </div>
  );
}
