"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { ProductSummary } from "@/features/catalog/types";
import { formatMoney } from "@/lib/money";
import { useCart } from "@/features/cart/CartProvider";
import { sortVariantsBySize } from "./size-order";

export interface SheetVariant { id: string; sku: string; size: string | null; colour: string | null; price: number; inStock: boolean }

/** Quick-add variant sheet. Split into its own chunk (next/dynamic in
 *  ProductCard) so archive pages do not ship sheet code for every card
 *  until a shopper actually opens it. Calm/clear, not ASOS-cluttered. */
export function QuickAddSheet({ product, onClose }: { product: ProductSummary; onClose: () => void }) {
  const { add, currencySymbol } = useCart();
  const [variants, setVariants] = useState<SheetVariant[] | null>(null);
  useEffect(() => {
    let live = true;
    fetch(`/api/products/${product.slug}/variants`).then((r) => r.json())
      .then((d: { variants?: SheetVariant[] }) => { if (live) setVariants(sortVariantsBySize(d.variants ?? [])); })
      .catch(() => { if (live) setVariants([]); });
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => { live = false; document.removeEventListener("keydown", onKey); };
  }, [product.slug, onClose]);
  return (
    <div className="fixed inset-0 z-(--z-dialog)" role="dialog" aria-modal="true" aria-label={`Choose options for ${product.name}`}>
      <button aria-label="Close" className="animate-fade absolute inset-0 bg-black/55" onClick={onClose} />
      <div className="absolute inset-x-0 bottom-0 max-h-[80dvh] overflow-y-auto rounded-t-lg bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:inset-x-auto sm:left-1/2 sm:top-1/2 sm:bottom-auto sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-lg">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-bold">{product.name}</p>
            <p className="text-sm tabular-nums text-muted-foreground">{formatMoney(product.price, currencySymbol)}</p>
          </div>
          <button aria-label="Close" onClick={onClose}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
            <X size={18} />
          </button>
        </div>
        <p className="mt-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">Select size / colour</p>
        <div className="mt-2 grid grid-cols-3 gap-2" role="group" aria-label="Size and colour options">
          {variants === null ? <p className="col-span-3 py-4 text-sm text-muted-foreground" role="status">Loading options…</p>
          : variants.length === 0 ? <p className="col-span-3 py-4 text-sm text-muted-foreground">No options available.</p>
          : variants.map((v) => (
            <button key={v.id} disabled={!v.inStock}
              aria-label={`${[v.size, v.colour].filter(Boolean).join(" / ") || "Default"}${v.inStock ? "" : " (out of stock)"}`}
              onClick={(e) => { add({ variantId: v.id, productId: product.id, slug: product.slug, name: product.name,
                sku: v.sku, size: v.size, colour: v.colour, price: v.price as typeof product.price,
                image: product.image, qty: 1 }, e.currentTarget); onClose(); }}
              className="min-h-11 rounded-md border border-border-strong px-2 text-sm font-semibold hover:border-brand hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40 disabled:line-through">
              {[v.size, v.colour].filter(Boolean).join(" / ") || "Default"}
              {v.price !== product.price ? <span className="block text-xs font-normal tabular-nums text-muted-foreground">{formatMoney(v.price as typeof product.price, currencySymbol)}</span> : null}
            </button>
          ))}
        </div>
        <Link href={`/product/${product.slug}`} className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold underline">
          View full details
        </Link>
      </div>
    </div>
  );
}
