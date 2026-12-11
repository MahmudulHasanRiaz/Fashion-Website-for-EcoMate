"use client";
import Link from "next/link";
import { useState } from "react";
import dynamic from "next/dynamic";
import { Heart, ImageOff, Star } from "lucide-react";
import type { ProductSummary } from "@/features/catalog/types";
import { sizeRangeLabel } from "@/features/catalog/size-order";
import { discountPercent, formatMoney } from "@/lib/money";
import { useCart } from "@/features/cart/CartProvider";
import { canQuickAdd } from "@/features/catalog/variant-selection";
import { useToast } from "@/components/ui/toast";
import { CARD_SIZES, srcSetFor } from "@/lib/image";
/**
 * Clean product card (audit chunk 3): 2-line name with reserved height so
 * rows align at any name length, brand/rating/size-range/price-range when
 * the data exists, ONE image overlay (wishlist), discount as price text,
 * and a labelled Add to bag / Choose options button below the price —
 * never an ambiguous "+" whose behaviour changes per product.
 * Radius discipline: subtle rounded-md everywhere, compact h-10 actions.
 */
const QuickAddSheet = dynamic(
  () => import("./QuickAddSheet").then((m) => m.QuickAddSheet),
  { ssr: false },
);

/** Designed placeholder — quiet panel + small icon, never the product name
 *  in giant text (audit: placeholder overlap). */
function Placeholder() {
  return (
    <span className="grid h-full place-items-center bg-gradient-to-br from-surface to-surface-hover" aria-hidden>
      <ImageOff size={26} className="text-muted-foreground/60" />
    </span>
  );
}

export function ProductCard({ product, layout = "grid" }: { product: ProductSummary; layout?: "grid" | "list" }) {
  const { add, wishlist, toggleWishlist, currencySymbol } = useCart();
  const [sheetOpen, setSheetOpen] = useState(false);
  const sheet = sheetOpen ? (
    <QuickAddSheet product={product} onClose={() => setSheetOpen(false)} />
  ) : null;
  const toast = useToast();
  // Single-variant quick-add adds the default variant: show ITS price, not a
  // possibly different base price (default-variant mismatch).
  const single = canQuickAdd(product.variantCount);
  const displayPrice = single && product.defaultVariantPrice
    ? product.defaultVariantPrice : product.price;
  const off = discountPercent(displayPrice, product.compareAtPrice);
  const wished = wishlist.includes(product.id);
  const sizes = sizeRangeLabel(product.sizes);
  const hasRange = !single && product.priceMin != null && product.priceMax != null
    && product.priceMax > product.priceMin;
  const meta = [product.brand, sizes ? `Sizes ${sizes}` : null].filter(Boolean).join(" · ");

  const priceBlock = (
    <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm tabular-nums">
      {hasRange ? (
        <span className="min-w-0 break-words font-bold">
          {formatMoney(product.priceMin!, currencySymbol)} – {formatMoney(product.priceMax!, currencySymbol)}
        </span>
      ) : (
        <>
          <span className="font-bold">{formatMoney(displayPrice, currencySymbol)}</span>
          {product.compareAtPrice ? (
            <span className="text-muted-foreground line-through">{formatMoney(product.compareAtPrice, currencySymbol)}</span>
          ) : null}
          {off ? <span className="font-semibold text-accent">-{off}%</span> : null}
        </>
      )}
    </p>
  );
  const ratingBlock = product.rating != null && (product.ratingCount ?? 0) > 0 ? (
    <span className="inline-flex items-center gap-1 tabular-nums">
      <Star size={12} aria-hidden className="fill-accent text-accent" />
      <span className="font-medium text-foreground">{product.rating.toFixed(1)}</span>
      <span>({product.ratingCount})</span>
      <span className="sr-only">average rating from {product.ratingCount} reviews</span>
    </span>
  ) : null;

  const action = !product.inStock ? (
    <span className="inline-flex h-10 items-center text-sm font-medium text-danger">Out of stock</span>
  ) : single && product.defaultVariantId ? (
    <button aria-label={`Add ${product.name} to bag`} onClick={(e) => add({
      variantId: product.defaultVariantId!, productId: product.id, slug: product.slug,
      name: product.name, sku: product.defaultVariantSku ?? product.sku,
      size: product.defaultVariantSize ?? null, colour: product.defaultVariantColour ?? null,
      price: product.defaultVariantPrice ?? product.price, image: product.image, qty: 1,
    }, e.currentTarget)}
      className="inline-flex h-10 w-full items-center justify-center rounded-md bg-brand px-3 text-sm font-semibold text-brand-foreground transition-colors duration-(--motion-fast) hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
      Add to bag
    </button>
  ) : (
    <button onClick={() => setSheetOpen(true)} aria-label={`Choose options for ${product.name}`}
      className="inline-flex h-10 w-full items-center justify-center rounded-md border border-border-strong px-3 text-sm font-semibold hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
      Choose options
    </button>
  );
  const wishButton = (overlay: boolean) => (
    <button aria-label={wished ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
      aria-pressed={wished}
      onClick={() => { toggleWishlist(product.id); toast(wished ? "Removed from wishlist" : "Saved to wishlist", "info"); }}
      className={overlay
        ? "absolute right-2 top-2 grid h-10 w-10 place-items-center rounded-md bg-background/90 transition-colors duration-(--motion-fast) hover:bg-background focus-visible:outline-2 focus-visible:outline-ring"
        : "grid h-10 w-10 shrink-0 place-items-center rounded-md border border-border hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring"}>
      <Heart size={16} className={wished ? "fill-accent text-accent" : ""} />
    </button>
  );

  if (layout === "list") {
    return (<>
      <article className="flex min-w-0 gap-3 border-b border-border py-4 sm:gap-4">
        <Link href={`/product/${product.slug}`} aria-label={product.name} className="product-image relative w-24 shrink-0 overflow-hidden rounded-md bg-surface sm:w-32">
          {product.image
            ? <img src={product.image} srcSet={srcSetFor(product.image, [320, 480, 640])} sizes="(max-width: 640px) 96px, 128px" alt={product.name} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
            : <Placeholder />}
        </Link>
        <div className="min-w-0 flex-1">
          <Link href={`/product/${product.slug}`} className="block font-medium leading-snug hover:text-brand hover:underline">
            <span className="line-clamp-2 break-words">{product.name}</span>
          </Link>
          {(meta || ratingBlock) && (
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
              {meta ? <span className="truncate">{meta}</span> : null}
              {ratingBlock}
            </p>
          )}
          <div className="mt-1.5">{priceBlock}</div>
          <div className="mt-2.5 flex items-center gap-2">
            <div className="w-full max-w-44">{action}</div>
            {wishButton(false)}
          </div>
        </div>
      </article>{sheet}</>
    );
  }
  return (<>
    <article className="group flex h-full min-w-0 flex-col">
      <div className="product-image relative overflow-hidden rounded-md bg-surface">
        <Link href={`/product/${product.slug}`} aria-label={product.name} className="absolute inset-0">
          {product.image
            ? <img src={product.image} srcSet={srcSetFor(product.image)} sizes={CARD_SIZES} alt={product.name} loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-(--motion-slow) ease-out group-hover:scale-105 motion-reduce:transform-none" />
            : <Placeholder />}
        </Link>
        {wishButton(true)}
      </div>
      <div className="flex flex-1 flex-col pt-2">
        <Link href={`/product/${product.slug}`} className="block text-sm font-medium leading-snug hover:text-brand hover:underline">
          {/* Reserved 2-line height: short and long names align in a row. */}
          <span className="line-clamp-2 min-h-10 break-words">{product.name}</span>
        </Link>
        {(meta || ratingBlock) && (
          <p className="mt-0.5 flex min-h-4 flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            {meta ? <span className="min-w-0 truncate">{meta}</span> : null}
            {ratingBlock}
          </p>
        )}
        <div className="mt-1">{priceBlock}</div>
        <div className="mt-auto pt-2.5">{action}</div>
      </div>
    </article>{sheet}</>
  );
}
