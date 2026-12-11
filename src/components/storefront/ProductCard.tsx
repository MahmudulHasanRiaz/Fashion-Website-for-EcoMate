"use client";
import Link from "next/link";
import { Heart, Plus } from "lucide-react";
import type { ProductSummary } from "@/features/catalog/types";
import { discountPercent, formatMoney } from "@/lib/money";
import { useCart } from "@/features/cart/CartProvider";
import { canQuickAdd } from "@/features/catalog/variant-selection";
/** Redesigned clean product card (Boss: ASOS mobile card rejected — clearer price/discount, no clutter). */
export function ProductCard({ product }: { product: ProductSummary }) {
  const { add, wishlist, toggleWishlist } = useCart();
  const off = discountPercent(product.price, product.compareAtPrice);
  const wished = wishlist.includes(product.id);
  return (
    <article className="group">
      <div className="product-image relative overflow-hidden rounded-lg bg-surface">
        <Link href={`/product/${product.slug}`} aria-label={product.name} className="absolute inset-0">
          {product.image
            ? <img src={product.image} alt={product.name} loading="lazy" decoding="async" className="h-full w-full object-cover" />
            : <span className="grid h-full place-items-center px-4 text-center text-sm text-muted-foreground">{product.name}</span>}
        </Link>
        {off ? <span className="absolute left-2 top-2 rounded bg-accent px-1.5 py-0.5 text-[11px] font-bold text-white">-{off}%</span> : null}
        {!product.inStock ? <span className="absolute inset-x-0 bottom-0 bg-black/70 py-1 text-center text-xs font-semibold text-white">Out of stock</span> : null}
        <button aria-label="Add to wishlist" onClick={() => toggleWishlist(product.id)}
          className="absolute right-1 top-1 grid min-h-11 min-w-11 place-items-center rounded-full bg-background/90 focus-visible:outline-2 focus-visible:outline-brand">
          <Heart size={16} className={wished ? "fill-accent text-accent" : ""} />
        </button>
        {product.inStock && product.defaultVariantId && canQuickAdd(product.variantCount) ? (
          <button aria-label={`Quick add ${product.name}`} onClick={(e) => add({
            variantId: product.defaultVariantId!, productId: product.id, slug: product.slug,
            name: product.name, sku: product.defaultVariantSku ?? product.sku,
            size: product.defaultVariantSize ?? null, colour: product.defaultVariantColour ?? null,
            price: product.defaultVariantPrice ?? product.price, image: product.image, qty: 1,
          }, e.currentTarget)}
            className="absolute bottom-1 right-1 grid min-h-11 min-w-11 place-items-center rounded-full bg-brand text-brand-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"><Plus size={16} /></button>
        ) : product.inStock ? (
          <Link href={`/product/${product.slug}`} aria-label={`Choose options for ${product.name}`}
            className="absolute bottom-1 right-1 grid min-h-11 min-w-11 place-items-center rounded-full bg-brand text-brand-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"><Plus size={16} /></Link>
        ) : null}
      </div>
      <div className="pt-2">
        <Link href={`/product/${product.slug}`} className="line-clamp-1 text-sm font-medium">{product.name}</Link>
        <p className="mt-0.5 flex items-baseline gap-2 text-sm">
          <span className="font-bold">{formatMoney(product.price)}</span>
          {product.compareAtPrice ? <span className="text-muted-foreground line-through">{formatMoney(product.compareAtPrice)}</span> : null}
        </p>
      </div>
    </article>
  );
}
