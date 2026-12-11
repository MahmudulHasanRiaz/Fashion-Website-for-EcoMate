"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Heart, Plus, X } from "lucide-react";
import type { ProductSummary } from "@/features/catalog/types";
import { discountPercent, formatMoney } from "@/lib/money";
import { useCart } from "@/features/cart/CartProvider";
import { canQuickAdd } from "@/features/catalog/variant-selection";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { sortVariantsBySize } from "./size-order";
/** Redesigned clean product card (Boss: ASOS mobile card rejected — clearer price/discount, no clutter). */
interface SheetVariant { id: string; sku: string; size: string | null; colour: string | null; price: number; inStock: boolean }
export function ProductCard({ product, layout = "grid" }: { product: ProductSummary; layout?: "grid" | "list" }) {
  const { add, wishlist, toggleWishlist } = useCart();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetVariants, setSheetVariants] = useState<SheetVariant[] | null>(null);
  useEffect(() => {
    if (!sheetOpen || sheetVariants) return;
    fetch(`/api/products/${product.slug}/variants`).then((r) => r.json())
      .then((d: { variants?: SheetVariant[] }) => setSheetVariants(sortVariantsBySize(d.variants ?? [])))
      .catch(() => setSheetVariants([]));
  }, [sheetOpen, sheetVariants, product.slug]);
  const sheet = sheetOpen ? (
    <div className="fixed inset-0 z-(--z-dialog)" role="dialog" aria-modal="true" aria-label={`Choose options for ${product.name}`}>
      <button aria-label="Close" className="animate-fade absolute inset-0 bg-black/55" onClick={() => setSheetOpen(false)} />
      <div className="absolute inset-x-0 bottom-0 max-h-[80dvh] overflow-y-auto rounded-t-lg bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:inset-x-auto sm:left-1/2 sm:top-1/2 sm:bottom-auto sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-lg">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-bold">{product.name}</p>
            <p className="text-sm tabular-nums text-muted-foreground">{formatMoney(product.price)}</p>
          </div>
          <button aria-label="Close" onClick={() => setSheetOpen(false)}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
            <X size={18} />
          </button>
        </div>
        <p className="mt-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">Select size / colour</p>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {sheetVariants === null ? <p className="col-span-3 py-4 text-sm text-muted-foreground">Loading options…</p>
          : sheetVariants.length === 0 ? <p className="col-span-3 py-4 text-sm text-muted-foreground">No options available.</p>
          : sheetVariants.map((v) => (
            <button key={v.id} disabled={!v.inStock}
              onClick={(e) => { add({ variantId: v.id, productId: product.id, slug: product.slug, name: product.name,
                sku: v.sku, size: v.size, colour: v.colour, price: v.price as typeof product.price,
                image: product.image, qty: 1 }, e.currentTarget); setSheetOpen(false); }}
              className="min-h-11 rounded-md border border-border-strong px-2 text-sm font-semibold hover:border-brand hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40 disabled:line-through">
              {[v.size, v.colour].filter(Boolean).join(" / ") || "Default"}
              {v.price !== product.price ? <span className="block text-xs font-normal tabular-nums text-muted-foreground">{formatMoney(v.price as typeof product.price)}</span> : null}
            </button>
          ))}
        </div>
        <Link href={`/product/${product.slug}`} className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold underline">
          View full details
        </Link>
      </div>
    </div>
  ) : null;
  const toast = useToast();
  // Single-variant quick-add adds the default variant: show ITS price, not a
  // possibly different base price (default-variant mismatch).
  const displayPrice = canQuickAdd(product.variantCount) && product.defaultVariantPrice
    ? product.defaultVariantPrice : product.price;
  const off = discountPercent(displayPrice, product.compareAtPrice);
  const wished = wishlist.includes(product.id);
  const quickAdd = product.inStock && product.defaultVariantId && canQuickAdd(product.variantCount) ? (
    <button aria-label={`Quick add ${product.name}`} onClick={(e) => add({
      variantId: product.defaultVariantId!, productId: product.id, slug: product.slug,
      name: product.name, sku: product.defaultVariantSku ?? product.sku,
      size: product.defaultVariantSize ?? null, colour: product.defaultVariantColour ?? null,
      price: product.defaultVariantPrice ?? product.price, image: product.image, qty: 1,
    }, e.currentTarget)}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-brand px-4 text-sm font-semibold text-brand-foreground transition-colors duration-(--motion-fast) hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
      <Plus size={16} /> Add to bag
    </button>
  ) : product.inStock ? (
    <button onClick={() => setSheetOpen(true)}
      className="inline-flex min-h-11 items-center rounded-md border border-border-strong px-4 text-sm font-semibold hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
      Choose options
    </button>
  ) : (
    <span className="inline-flex min-h-11 items-center text-sm font-medium text-danger">Out of stock</span>
  );
  if (layout === "list") {
    return (<>
      <article className="flex gap-3 border-b border-border py-3">
        <Link href={`/product/${product.slug}`} aria-label={product.name} className="product-image relative w-24 shrink-0 overflow-hidden rounded-lg bg-surface sm:w-32">
          {product.image
            ? <img src={product.image} alt={product.name} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
            : <span className="grid h-full place-items-center px-2 text-center text-xs text-muted-foreground">{product.name}</span>}
          {off ? <Badge tone="accent" className="absolute left-1.5 top-1.5">-{off}%</Badge> : null}
        </Link>
        <div className="min-w-0 flex-1">
          <Link href={`/product/${product.slug}`} className="block py-0.5 font-medium leading-snug hover:text-brand hover:underline">
            <span className="line-clamp-2">{product.name}</span>
          </Link>
          <p className="text-xs text-muted-foreground">{product.category ?? ""}</p>
          <p className="mt-1 flex flex-wrap items-baseline gap-2 tabular-nums">
            <span className="text-lg font-bold">{formatMoney(displayPrice)}</span>
            {product.compareAtPrice ? <span className="text-sm text-muted-foreground line-through">{formatMoney(product.compareAtPrice)}</span> : null}
            <span className={`text-xs font-semibold ${product.inStock ? "text-success" : "text-danger"}`}>{product.inStock ? "In stock" : "Out of stock"}</span>
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {quickAdd}
            <button aria-label={wished ? "Remove from wishlist" : "Add to wishlist"} aria-pressed={wished}
              onClick={() => { toggleWishlist(product.id); toast(wished ? "Removed from wishlist" : "Saved to wishlist", "info"); }}
              className="grid min-h-11 min-w-11 place-items-center rounded-full border border-border hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
              <Heart size={16} className={wished ? "fill-accent text-accent" : ""} />
            </button>
          </div>
        </div>
      </article>{sheet}</>
    );
  }
  return (<>
    <article className="group">
      <div className="product-image relative overflow-hidden rounded-lg bg-surface">
        <Link href={`/product/${product.slug}`} aria-label={product.name} className="absolute inset-0">
          {product.image
            ? <img src={product.image} alt={product.name} loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-(--motion-slow) ease-out group-hover:scale-105 motion-reduce:transform-none" />
            : <span className="grid h-full place-items-center px-4 text-center text-sm text-muted-foreground">{product.name}</span>}
        </Link>
        {off ? <Badge tone="accent" className="absolute left-2 top-2">-{off}%</Badge> : null}
        {!product.inStock ? <span className="absolute inset-x-0 bottom-0 bg-black/70 py-1 text-center text-xs font-semibold text-white">Out of stock</span> : null}
        <button aria-label={wished ? "Remove from wishlist" : "Add to wishlist"} aria-pressed={wished} onClick={() => { toggleWishlist(product.id); toast(wished ? "Removed from wishlist" : "Saved to wishlist", "info"); }}
          className="absolute right-2 top-2 grid min-h-11 min-w-11 place-items-center rounded-full bg-background/90 transition-[background-color,transform] duration-(--motion-fast) hover:bg-background active:scale-95 motion-reduce:transform-none">
          <Heart size={16} className={wished ? "fill-accent text-accent" : ""} />
        </button>
        {product.inStock && product.defaultVariantId && canQuickAdd(product.variantCount) ? (
          <button aria-label={`Quick add ${product.name}`} onClick={(e) => add({
            variantId: product.defaultVariantId!, productId: product.id, slug: product.slug,
            name: product.name, sku: product.defaultVariantSku ?? product.sku,
            size: product.defaultVariantSize ?? null, colour: product.defaultVariantColour ?? null,
            price: product.defaultVariantPrice ?? product.price, image: product.image, qty: 1,
          }, e.currentTarget)}
            className="absolute bottom-2 right-2 grid min-h-11 min-w-11 place-items-center rounded-full bg-brand text-brand-foreground transition-colors duration-(--motion-fast) hover:bg-brand-hover active:bg-brand-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><Plus size={16} /></button>
        ) : product.inStock ? (
          <button onClick={() => setSheetOpen(true)} aria-label={`Choose options for ${product.name}`}
            className="absolute bottom-2 right-2 grid min-h-11 min-w-11 place-items-center rounded-md bg-brand text-brand-foreground transition-colors duration-(--motion-fast) hover:bg-brand-hover active:bg-brand-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><Plus size={16} /></button>
        ) : null}
      </div>
      <div className="pt-1.5">
        <Link href={`/product/${product.slug}`} className="block py-0.5 text-sm font-medium leading-snug hover:text-brand hover:underline"><span className="line-clamp-1">{product.name}</span></Link>
        <p className="mt-1 flex flex-wrap items-baseline gap-2 text-sm tabular-nums">
          <span className="font-bold">{formatMoney(displayPrice)}</span>
          {product.compareAtPrice ? <span className="text-muted-foreground line-through">{formatMoney(product.compareAtPrice)}</span> : null}
        </p>
      </div>
    </article>{sheet}</>
  );
}
