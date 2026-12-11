"use client";
import Link from "next/link";
import { Banknote, Minus, Plus, Trash2 } from "lucide-react";
import { useCart } from "@/features/cart/CartProvider";
import { formatMoney } from "@/lib/money";
import { buttonClasses } from "@/components/ui/classes";
import { EmptyState } from "@/components/ui/empty-state";
import { FreeDeliveryProgress } from "./FreeDeliveryProgress";
import { qtyBtnCls, qtyCountCls, summaryCls } from "./recipes";
import { Skeleton } from "@/components/ui/skeleton";

export function CartView({ codEnabled }: { codEnabled: boolean }) {
  const { items, subtotal, updateQty, remove, freeDeliveryMin, hydrated, currencySymbol } = useCart();
  if (!hydrated) {
    return (
      <div className="mt-6 space-y-3" role="status" aria-label="Loading your bag">
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-lg" />)}
      </div>
    );
  }
  if (items.length === 0) {
    return (
      <div className="mt-6">
        <EmptyState title="Your bag is empty" body="Add something you love and it will show up here."
          actionHref="/shop" actionLabel="Start shopping" />
      </div>
    );
  }
  return (
    <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_360px] lg:gap-8">
      <div>
        {items.map((i) => (
          <div key={i.variantId} className="flex gap-3 border-b border-border py-3">
            <Link href={`/product/${i.slug}`} aria-label={i.name} className="product-image relative w-[72px] shrink-0 overflow-hidden rounded-md bg-surface">
              {i.image ? <img src={i.image} alt="" className="absolute inset-0 h-full w-full object-cover" /> : null}
            </Link>
            <div className="min-w-0 flex-1">
              <Link href={`/product/${i.slug}`} className="block py-0.5 font-medium leading-snug hover:underline">
                <span className="line-clamp-2">{i.name}</span>
              </Link>
              <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{[i.size, i.colour, i.sku].filter(Boolean).join(" · ")}</p>
              <p className="mt-1 text-sm tabular-nums text-muted-foreground">{formatMoney(i.price, currencySymbol)} each · <span className="font-bold text-foreground">{formatMoney(i.price * i.qty, currencySymbol)}</span></p>
              <div className="mt-2 flex items-center gap-2">
                <button aria-label={`Decrease quantity of ${i.name}`} onClick={() => updateQty(i.variantId, i.qty - 1)} className={qtyBtnCls}><Minus size={16} /></button>
                <span className={qtyCountCls} aria-label={`Quantity ${i.qty}`}>{i.qty}</span>
                <button aria-label={`Increase quantity of ${i.name}`} onClick={() => updateQty(i.variantId, i.qty + 1)} className={qtyBtnCls}><Plus size={16} /></button>
                <button aria-label={`Remove ${i.name} from bag`} onClick={() => remove(i.variantId)}
                  className="ml-auto grid h-11 w-11 place-items-center rounded-md text-muted-foreground transition-colors duration-(--motion-fast) hover:bg-danger-surface hover:text-danger focus-visible:outline-2 focus-visible:outline-ring">
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          </div>
        ))}
        <Link href="/shop" className="inline-flex min-h-11 items-center text-sm font-semibold underline">Continue shopping</Link>
      </div>
      <aside className={summaryCls} aria-label="Order summary">
        <h2 className="text-lg font-bold">Summary</h2>
        <div className="mt-4"><FreeDeliveryProgress subtotal={subtotal} freeDeliveryMin={freeDeliveryMin} /></div>
        <dl className="mt-4 space-y-2 tabular-nums">
          <div className="flex justify-between"><dt>Subtotal</dt><dd className="font-bold">{formatMoney(subtotal, currencySymbol)}</dd></div>
          <div className="flex justify-between text-muted-foreground">
            <dt>Delivery</dt>
            <dd>{freeDeliveryMin > 0 && subtotal >= freeDeliveryMin ? "Free" : "Calculated at checkout"}</dd>
          </div>
        </dl>
        {codEnabled ? (
          <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
            <Banknote size={16} aria-hidden className="text-muted-foreground" /> Cash on delivery available
          </p>
        ) : null}
        <Link href="/checkout" className={buttonClasses("primary", "mt-5 w-full")}>Checkout</Link>
        <p className="mt-2 text-center text-xs text-muted-foreground">Delivery charge is confirmed before you place the order.</p>
      </aside>
    </div>
  );
}
