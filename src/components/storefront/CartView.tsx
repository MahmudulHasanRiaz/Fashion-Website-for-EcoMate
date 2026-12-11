"use client";
import Link from "next/link";
import { Banknote, Minus, Plus, Trash2 } from "lucide-react";
import { useCart } from "@/features/cart/CartProvider";
import { formatMoney } from "@/lib/money";
import { buttonClasses } from "@/components/ui/classes";
import { EmptyState } from "@/components/ui/empty-state";
import { FreeDeliveryProgress } from "./FreeDeliveryProgress";

export function CartView({ codEnabled }: { codEnabled: boolean }) {
  const { items, subtotal, updateQty, remove, freeDeliveryMin } = useCart();
  if (items.length === 0) {
    return (
      <div className="mt-6">
        <EmptyState title="Your bag is empty" body="Add something you love and it will show up here."
          actionHref="/shop" actionLabel="Start shopping" />
      </div>
    );
  }
  const qtyBtn = "grid min-h-11 min-w-11 place-items-center rounded-full border border-border-strong transition-colors duration-(--motion-fast) hover:bg-surface";
  return (
    <div className="mt-6 grid items-start gap-8 lg:grid-cols-[1fr_360px]">
      <div className="space-y-3">
        {items.map((i) => (
          <div key={i.variantId} className="flex gap-4 rounded-xl border border-border p-3">
            <Link href={`/product/${i.slug}`} aria-label={i.name} className="product-image relative w-[72px] shrink-0 overflow-hidden rounded-md bg-surface">
              {i.image ? <img src={i.image} alt="" className="absolute inset-0 h-full w-full object-cover" /> : null}
            </Link>
            <div className="min-w-0 flex-1">
              <Link href={`/product/${i.slug}`} className="flex min-h-11 items-center font-medium hover:underline">
                <span className="line-clamp-2">{i.name}</span>
              </Link>
              <p className="text-xs text-muted-foreground">{[i.size, i.colour, i.sku].filter(Boolean).join(" · ")}</p>
              <p className="mt-1 text-sm text-muted-foreground">{formatMoney(i.price)} each</p>
              <div className="mt-2 flex items-center gap-2">
                <button aria-label={`Decrease quantity of ${i.name}`} onClick={() => updateQty(i.variantId, i.qty - 1)} className={qtyBtn}><Minus size={15} /></button>
                <span className="min-w-6 text-center text-sm font-semibold" aria-label={`Quantity ${i.qty}`}>{i.qty}</span>
                <button aria-label={`Increase quantity of ${i.name}`} onClick={() => updateQty(i.variantId, i.qty + 1)} className={qtyBtn}><Plus size={15} /></button>
                <button aria-label={`Remove ${i.name} from bag`} onClick={() => remove(i.variantId)}
                  className="ml-auto grid min-h-11 min-w-11 place-items-center rounded-full text-muted-foreground transition-colors duration-(--motion-fast) hover:bg-danger-surface hover:text-danger">
                  <Trash2 size={17} />
                </button>
              </div>
            </div>
            <p className="shrink-0 font-bold">{formatMoney(i.price * i.qty)}</p>
          </div>
        ))}
        <Link href="/shop" className="inline-flex min-h-11 items-center text-sm font-semibold underline">Continue shopping</Link>
      </div>
      <aside className="rounded-2xl border border-border bg-surface/60 p-5 lg:sticky lg:top-20" aria-label="Order summary">
        <h2 className="text-lg font-bold">Summary</h2>
        <div className="mt-4"><FreeDeliveryProgress subtotal={subtotal} freeDeliveryMin={freeDeliveryMin} /></div>
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between"><dt>Subtotal</dt><dd className="font-bold">{formatMoney(subtotal)}</dd></div>
          <div className="flex justify-between text-muted-foreground">
            <dt>Delivery</dt>
            <dd>{freeDeliveryMin > 0 && subtotal >= freeDeliveryMin ? "Free" : "Calculated at checkout"}</dd>
          </div>
        </dl>
        {codEnabled ? (
          <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
            <Banknote size={16} aria-hidden className="text-success" /> Cash on delivery available
          </p>
        ) : null}
        <Link href="/checkout" className={buttonClasses("primary", "mt-5 w-full")}>Checkout</Link>
        <p className="mt-2 text-center text-xs text-muted-foreground">Delivery charge is confirmed before you place the order.</p>
      </aside>
    </div>
  );
}
