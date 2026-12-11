"use client";
import Link from "next/link";
import { Minus, Plus, Trash2 } from "lucide-react";
import { useCart } from "@/features/cart/CartProvider";
import { formatMoney } from "@/lib/money";
export default function CartPage() {
  const { items, subtotal, updateQty, remove } = useCart();
  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <h1 className="text-2xl font-bold">Your bag</h1>
      {items.length === 0 ? (
        <div className="py-16 text-center">
          <p className="text-muted-foreground">Your bag is empty.</p>
          <Link href="/shop" className="mt-4 inline-block rounded-full bg-brand px-6 py-3 text-sm font-semibold text-brand-foreground">Start shopping</Link>
        </div>
      ) : (
        <>
          <div className="mt-6 space-y-4">
            {items.map((i) => (
              <div key={i.variantId} className="flex gap-4 rounded-xl border border-border p-3">
                {i.image ? <img src={i.image} alt="" className="h-24 w-[72px] rounded-md object-cover" /> : <div className="h-24 w-[72px] rounded-md bg-surface" />}
                <div className="min-w-0 flex-1">
                  <Link href={`/product/${i.slug}`} className="font-medium">{i.name}</Link>
                  <p className="text-xs text-muted-foreground">{[i.size, i.colour, i.sku].filter(Boolean).join(" · ")}</p>
                  <p className="mt-1 font-bold">{formatMoney(i.price)}</p>
                  <div className="mt-2 flex items-center gap-2">
                    <button aria-label="Decrease" onClick={() => updateQty(i.variantId, i.qty - 1)} className="rounded-full border border-border p-1.5"><Minus size={13} /></button>
                    <span className="text-sm font-semibold">{i.qty}</span>
                    <button aria-label="Increase" onClick={() => updateQty(i.variantId, i.qty + 1)} className="rounded-full border border-border p-1.5"><Plus size={13} /></button>
                    <button aria-label="Remove" onClick={() => remove(i.variantId)} className="ml-auto text-muted-foreground"><Trash2 size={16} /></button>
                  </div>
                </div>
                <p className="font-bold">{formatMoney(i.price * i.qty)}</p>
              </div>
            ))}
          </div>
          <div className="mt-6 rounded-xl bg-surface p-4 text-sm">
            <p className="flex justify-between"><span>Subtotal</span><span className="font-bold">{formatMoney(subtotal)}</span></p>
            <p className="mt-1 text-muted-foreground">Delivery charge calculated at checkout.</p>
            <Link href="/checkout" className="mt-4 block rounded-full bg-brand py-3 text-center font-semibold text-brand-foreground">Checkout</Link>
          </div>
        </>
      )}
    </div>
  );
}
