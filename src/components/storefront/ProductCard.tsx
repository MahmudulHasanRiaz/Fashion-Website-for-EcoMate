"use client";
import Link from "next/link";
import { Heart, Plus } from "lucide-react";
import type { ProductSummary } from "@/features/catalog/types";
import { discountPercent, formatMoney } from "@/lib/money";
import { useCart } from "@/features/cart/CartProvider";
import { canQuickAdd } from "@/features/catalog/variant-selection";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
/** Redesigned clean product card (Boss: ASOS mobile card rejected — clearer price/discount, no clutter). */
export function ProductCard({ product, layout = "grid" }: { product: ProductSummary; layout?: "grid" | "list" }) {
  const { add, wishlist, toggleWishlist } = useCart();
  const toast = useToast();
  const off = discountPercent(product.price, product.compareAtPrice);
  const wished = wishlist.includes(product.id);
  const quickAdd = product.inStock && product.defaultVariantId && canQuickAdd(product.variantCount) ? (
    <button aria-label={`Quick add ${product.name}`} onClick={(e) => add({
      variantId: product.defaultVariantId!, productId: product.id, slug: product.slug,
      name: product.name, sku: product.defaultVariantSku ?? product.sku,
      size: product.defaultVariantSize ?? null, colour: product.defaultVariantColour ?? null,
      price: product.defaultVariantPrice ?? product.price, image: product.image, qty: 1,
    }, e.currentTarget)}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-brand px-4 text-sm font-semibold text-brand-foreground transition-colors duration-(--motion-fast) hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
      <Plus size={16} /> Add to bag
    </button>
  ) : product.inStock ? (
    <Link href={`/product/${product.slug}`}
      className="inline-flex min-h-11 items-center rounded-full border border-border-strong px-4 text-sm font-semibold hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
      Choose options
    </Link>
  ) : (
    <span className="inline-flex min-h-11 items-center text-sm font-medium text-danger">Out of stock</span>
  );
  if (layout === "list") {
    return (
      <article className="flex gap-4 rounded-xl border border-border p-3">
        <Link href={`/product/${product.slug}`} aria-label={product.name} className="product-image relative w-24 shrink-0 overflow-hidden rounded-lg bg-surface sm:w-32">
          {product.image
            ? <img src={product.image} alt={product.name} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
            : <span className="grid h-full place-items-center px-2 text-center text-xs text-muted-foreground">{product.name}</span>}
          {off ? <Badge tone="accent" className="absolute left-1.5 top-1.5">-{off}%</Badge> : null}
        </Link>
        <div className="min-w-0 flex-1">
          <Link href={`/product/${product.slug}`} className="flex min-h-11 items-center font-medium hover:text-brand hover:underline">
            <span className="line-clamp-2">{product.name}</span>
          </Link>
          <p className="text-xs text-muted-foreground">{[product.category, `SKU: ${product.sku}`].filter(Boolean).join(" · ")}</p>
          <p className="mt-1.5 flex flex-wrap items-baseline gap-2">
            <span className="text-lg font-bold">{formatMoney(product.price)}</span>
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
      </article>
    );
  }
  return (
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
          className="absolute right-1 top-1 grid min-h-11 min-w-11 place-items-center rounded-full bg-background/90 shadow-sm transition-[background-color,transform] duration-(--motion-fast) hover:bg-background active:scale-95 motion-reduce:transform-none">
          <Heart size={16} className={wished ? "fill-accent text-accent" : ""} />
        </button>
        {product.inStock && product.defaultVariantId && canQuickAdd(product.variantCount) ? (
          <button aria-label={`Quick add ${product.name}`} onClick={(e) => add({
            variantId: product.defaultVariantId!, productId: product.id, slug: product.slug,
            name: product.name, sku: product.defaultVariantSku ?? product.sku,
            size: product.defaultVariantSize ?? null, colour: product.defaultVariantColour ?? null,
            price: product.defaultVariantPrice ?? product.price, image: product.image, qty: 1,
          }, e.currentTarget)}
            className="absolute bottom-1 right-1 grid min-h-11 min-w-11 place-items-center rounded-full bg-brand text-brand-foreground transition-colors duration-(--motion-fast) hover:bg-brand-hover active:bg-brand-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><Plus size={16} /></button>
        ) : product.inStock ? (
          <Link href={`/product/${product.slug}`} aria-label={`Choose options for ${product.name}`}
            className="absolute bottom-1 right-1 grid min-h-11 min-w-11 place-items-center rounded-full bg-brand text-brand-foreground transition-colors duration-(--motion-fast) hover:bg-brand-hover active:bg-brand-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><Plus size={16} /></Link>
        ) : null}
      </div>
      <div className="pt-2">
        <Link href={`/product/${product.slug}`} className="flex min-h-11 items-center text-sm font-medium hover:text-brand hover:underline"><span className="line-clamp-1">{product.name}</span></Link>
        <p className="mt-0.5 flex items-baseline gap-2 text-sm">
          <span className="font-bold">{formatMoney(product.price)}</span>
          {product.compareAtPrice ? <span className="text-muted-foreground line-through">{formatMoney(product.compareAtPrice)}</span> : null}
        </p>
      </div>
    </article>
  );
}
