"use client";
import Link from "next/link";
import { Minus, Plus, Trash2 } from "lucide-react";
import { useCart } from "@/features/cart/CartProvider";
import { formatMoney } from "@/lib/money";
import { buttonClasses } from "@/components/ui/classes";
export default function CartPage() {
  const { items, subtotal, updateQty, remove } = useCart();
  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <h1 className="font-bold">Your bag</h1>
      {items.length === 0 ? (
        <div className="py-16 text-center">
          <p className="text-muted-foreground">Your bag is empty.</p>
          <Link href="/shop" className={buttonClasses("primary", "mt-4")}>Start shopping</Link>
        </div>
      ) : (
        <>
          <div className="mt-6 space-y-4">
            {items.map((i) => (
              <div key={i.variantId} className="flex gap-4 rounded-xl border border-border p-3">
                {i.image ? <img src={i.image} alt="" className="h-24 w-[72px] rounded-md object-cover" /> : <div className="h-24 w-[72px] rounded-md bg-surface" />}
                <div className="min-w-0 flex-1">
                  <Link href={`/product/${i.slug}`} className="inline-flex min-h-11 items-center font-medium hover:underline">{i.name}</Link>
                  <p className="text-xs text-muted-foreground">{[i.size, i.colour, i.sku].filter(Boolean).join(" · ")}</p>
                  <p className="mt-1 font-bold">{formatMoney(i.price)}</p>
                  <div className="mt-2 flex items-center gap-2">
                    <button aria-label="Decrease" onClick={() => updateQty(i.variantId, i.qty - 1)} className="grid min-h-11 min-w-11 place-items-center rounded-full border border-border-strong transition-colors duration-(--motion-fast) hover:bg-surface"><Minus size={15} /></button>
                    <span className="text-sm font-semibold">{i.qty}</span>
                    <button aria-label="Increase" onClick={() => updateQty(i.variantId, i.qty + 1)} className="grid min-h-11 min-w-11 place-items-center rounded-full border border-border-strong transition-colors duration-(--motion-fast) hover:bg-surface"><Plus size={15} /></button>
                    <button aria-label="Remove" onClick={() => remove(i.variantId)} className="ml-auto grid min-h-11 min-w-11 place-items-center rounded-full text-muted-foreground transition-colors duration-(--motion-fast) hover:bg-danger-surface hover:text-danger"><Trash2 size={17} /></button>
                  </div>
                </div>
                <p className="font-bold">{formatMoney(i.price * i.qty)}</p>
              </div>
            ))}
          </div>
          <div className="mt-6 rounded-xl bg-surface p-4 text-sm">
            <p className="flex justify-between"><span>Subtotal</span><span className="font-bold">{formatMoney(subtotal)}</span></p>
            <p className="mt-1 text-muted-foreground">Delivery charge calculated at checkout.</p>
            <Link href="/checkout" className={buttonClasses("primary", "mt-4 w-full")}>Checkout</Link>
          </div>
        </>
      )}
    </div>
  );
}
