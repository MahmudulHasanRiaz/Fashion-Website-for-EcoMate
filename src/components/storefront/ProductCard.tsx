"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Check, Heart, Plus, Star } from "lucide-react";
import { ProductPlaceholder } from "./ProductPlaceholder";
import type { ProductSummary } from "@/features/catalog/types";
import { sizeRangeLabel } from "@/features/catalog/size-order";
import { discountPercent, formatMoney } from "@/lib/money";
import { useCart } from "@/features/cart/CartProvider";
import { canQuickAdd } from "@/features/catalog/variant-selection";
import { useToast } from "@/components/ui/toast";
import { CARD_SIZES, srcSetFor } from "@/lib/image";
/**
 * Fashion-first product card: the image is king (mobile grids run
 * 6px uniform frame, see PRODUCT_GRID), info below is compact — title (1–2
 * lines, dynamic), price + discount, rating only when it exists;
 * brand/size-range noise is desktop-only. No labelled "Choose options"
 * / "Add to bag" bar: one small circular "+" overlay bottom-right of
 * the image — single-variant adds instantly (icon flips to a check),
 * multi-variant opens the compact size/colour sheet. Image/title tap
 * goes to the PDP. Wishlist heart is a small subtle circle top-right.
 */
const QuickAddSheet = dynamic(
  () => import("./QuickAddSheet").then((m) => m.QuickAddSheet),
  { ssr: false },
);

function Placeholder({ name }: { name: string }) {
  return <ProductPlaceholder name={name} />;
}

export function ProductCard({ product, layout = "grid" }: { product: ProductSummary; layout?: "grid" | "list" }) {
  const { add, wishlist, toggleWishlist, currencySymbol } = useCart();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [added, setAdded] = useState(false);
  const addedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (addedTimer.current) clearTimeout(addedTimer.current); }, []);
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
    <p className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-[13px] tabular-nums sm:text-sm">
      {hasRange ? (
        <span className="min-w-0 break-words font-bold">
          {formatMoney(product.priceMin!, currencySymbol)} – {formatMoney(product.priceMax!, currencySymbol)}
        </span>
      ) : (
        <>
          <span className="font-bold">{formatMoney(displayPrice, currencySymbol)}</span>
          {product.compareAtPrice ? (
            <span className="text-xs text-muted-foreground line-through sm:text-[13px]">{formatMoney(product.compareAtPrice, currencySymbol)}</span>
          ) : null}
          {off ? <span className="text-xs font-semibold text-accent sm:text-[13px]">-{off}%</span> : null}
        </>
      )}
    </p>
  );
  const ratingBlock = product.rating != null && (product.ratingCount ?? 0) > 0 ? (
    <span className="inline-flex items-center gap-1 tabular-nums">
      <Star size={11} aria-hidden className="fill-accent text-accent" />
      <span className="font-medium text-foreground">{product.rating.toFixed(1)}</span>
      <span>({product.ratingCount})</span>
      <span className="sr-only">average rating from {product.ratingCount} reviews</span>
    </span>
  ) : null;
  // Brand/sizes are desktop-only; on mobile the line exists only for rating.
  const metaBlock = (meta || ratingBlock) ? (
    <p className={`mt-0.5 flex-wrap items-center gap-x-2 text-xs text-muted-foreground ${ratingBlock ? "flex" : "hidden sm:flex"}`}>
      {meta ? <span className="hidden min-w-0 truncate sm:inline">{meta}</span> : null}
      {ratingBlock}
    </p>
  ) : null;

  const quickAdd = (overlay: boolean) => {
    if (!product.inStock) return overlay ? (
      <span className="absolute left-1.5 top-1.5 rounded-sm bg-background/90 px-1.5 py-0.5 text-[11px] font-semibold text-danger backdrop-blur sm:left-2 sm:top-2">
        Out of stock
      </span>
    ) : (
      <span className="inline-flex h-9 items-center text-[13px] font-medium text-danger">Out of stock</span>
    );
    const instant = single && product.defaultVariantId;
    return (
      <button
        aria-label={instant ? `Add ${product.name} to bag` : `Quick add ${product.name}`}
        title="Quick add"
        onClick={(e) => {
          if (!instant) { setSheetOpen(true); return; }
          add({
            variantId: product.defaultVariantId!, productId: product.id, slug: product.slug,
            name: product.name, sku: product.defaultVariantSku ?? product.sku,
            size: product.defaultVariantSize ?? null, colour: product.defaultVariantColour ?? null,
            price: product.defaultVariantPrice ?? product.price, image: product.image, qty: 1,
          }, e.currentTarget);
          setAdded(true);
          if (addedTimer.current) clearTimeout(addedTimer.current);
          addedTimer.current = setTimeout(() => setAdded(false), 1600);
        }}
        className={`group/add ${overlay ? "absolute bottom-0.5 right-0.5 sm:bottom-1 sm:right-1" : "shrink-0"} grid h-10 w-10 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring`}>
        {/* Minimal cute: soft asymmetric squircle/blob (Boss screenshot shape)
            inside the full 40px tap target. */}
        <span aria-hidden style={{ borderRadius: "46% 54% 52% 48% / 58% 52% 48% 42%" }} className={`grid h-8 w-9 place-items-center shadow-[0_2px_10px_rgb(0_0_0/0.14)] ring-1 ring-black/10 backdrop-blur-md transition-all duration-(--motion-fast) group-hover/add:scale-105 group-active/add:scale-95 motion-reduce:transform-none dark:ring-white/10 ${
          added
            ? "bg-brand text-brand-foreground"
            : "bg-[#fff7ea]/95 text-neutral-800 group-hover/add:bg-brand group-hover/add:text-brand-foreground dark:bg-[#fff7ea]/90"
        }`}>
          {added
            ? <Check size={14} strokeWidth={1.8} aria-hidden />
            : <Plus size={14} strokeWidth={1.5} aria-hidden />}
        </span>
        <span role="status" className="sr-only">{added ? "Added to bag" : ""}</span>
      </button>
    );
  };
  const wishButton = (overlay: boolean) => (
    <button aria-label={wished ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
      aria-pressed={wished}
      onClick={() => { toggleWishlist(product.id); toast(wished ? "Removed from wishlist" : "Saved to wishlist", "info"); }}
      className={overlay
        ? "absolute right-0.5 top-0.5 grid h-10 w-10 place-items-center rounded-full text-white drop-shadow-[0_1px_3px_rgb(0_0_0/0.55)] transition-transform duration-(--motion-fast) hover:scale-110 focus-visible:outline-2 focus-visible:outline-ring sm:right-1 sm:top-1"
        : "grid h-10 w-10 shrink-0 place-items-center rounded-full hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring "}>
      <Heart size={16} strokeWidth={1.6} className={wished ? "fill-accent text-accent" : ""} />
    </button>
  );

  if (layout === "list") {
    return (<>
      <article className="flex min-w-0 gap-3 border-b border-border py-3 sm:gap-4 sm:py-4">
        <Link href={`/product/${product.slug}`} aria-label={product.name} className="product-image relative w-28 shrink-0 overflow-hidden rounded-sm bg-surface sm:w-32 sm:rounded-md">
          {product.image
            ? <img src={product.image} srcSet={srcSetFor(product.image, [320, 480, 640])} sizes="(max-width: 640px) 112px, 128px" alt={product.name} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
            : <Placeholder name={product.name} />}
        </Link>
        <div className="min-w-0 flex-1">
          <Link href={`/product/${product.slug}`} className="block text-sm font-medium leading-snug hover:text-brand hover:underline">
            <span className="line-clamp-2 break-words">{product.name}</span>
          </Link>
          {metaBlock}
          <div className="mt-1">{priceBlock}</div>
          <div className="mt-2 flex items-center gap-2">
            {quickAdd(false)}
            {wishButton(false)}
          </div>
        </div>
      </article>{sheet}</>
    );
  }
  return (<>
    <article className="group flex h-full min-w-0 flex-col">
      <div className="product-image relative overflow-hidden rounded-[2px] bg-surface sm:rounded-md">
        <Link href={`/product/${product.slug}`} aria-label={product.name} className="absolute inset-0">
          {product.image
            ? <img src={product.image} srcSet={srcSetFor(product.image)} sizes={CARD_SIZES} alt={product.name} loading="lazy" decoding="async" className={`h-full w-full object-cover transition-transform duration-(--motion-slow) ease-out group-hover:scale-105 motion-reduce:transform-none ${product.inStock ? "" : "opacity-75 saturate-50"}`} />
            : <Placeholder name={product.name} />}
        </Link>
        {wishButton(true)}
        {quickAdd(true)}
      </div>
      {/* Small mobile inset so text aligns inside the image edge. */}
      <div className="flex flex-1 flex-col px-1 pt-1.5 sm:px-0 sm:pt-2">
        <Link href={`/product/${product.slug}`} className="block text-[13px] font-medium leading-[1.3] hover:text-brand hover:underline sm:text-sm sm:leading-snug">
          <span className="line-clamp-2 break-words">{product.name}</span>
        </Link>
        {metaBlock}
        <div className="mt-auto pt-1">{priceBlock}</div>
      </div>
    </article>{sheet}</>
  );
}
