"use client";
import { useMemo, useState } from "react";
import { Heart, ShoppingBag } from "lucide-react";
import type { ProductDetail } from "@/server/catalog/queries";
import { formatMoney, discountPercent } from "@/lib/money";
import { useCart } from "@/features/cart/CartProvider";
import {
  findVariant, firstInStockVariant, optionState, variantInStock,
} from "@/features/catalog/variant-selection";

export function ProductPurchase({ product }: { product: ProductDetail }) {
  const { add, wishlist, toggleWishlist } = useCart();
  const sizes = useMemo(() => [...new Set(product.variants.map((v) => v.size).filter(Boolean))] as string[], [product]);
  const colours = useMemo(() => [...new Set(product.variants.map((v) => v.colour).filter(Boolean))] as string[], [product]);
  const initial = useMemo(() => firstInStockVariant(product.variants), [product]);
  const [size, setSize] = useState<string | null>(initial?.size ?? null);
  const [colour, setColour] = useState<string | null>(initial?.colour ?? null);
  const [qty, setQty] = useState(1);
  const [img, setImg] = useState(0);
  // Exact combination only — never fall back to a different variant.
  const variant = findVariant(product.variants, size, colour);
  const comboMissing = product.variants.length > 0 && !variant;
  const inStock = variant ? variantInStock(variant) : false;
  const maxQty = variant && inStock ? Math.max(1, variant.stockQty) : 1;
  const off = variant ? discountPercent(variant.price, variant.compareAtPrice) : null;
  const wished = wishlist.includes(product.id);
  const optionCls = (selected: boolean, state: string) =>
    `min-h-11 min-w-11 rounded-md border px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
      selected ? "border-brand bg-brand text-brand-foreground" : "border-border"
    } ${state === "out-of-stock" ? "text-muted-foreground line-through opacity-60" : ""} disabled:cursor-not-allowed`;
  return (
    <div className="grid gap-8 md:grid-cols-2">
      <div className="min-w-0">
        <div className="product-image overflow-hidden rounded-xl bg-surface">
          {product.images[img]
            ? <img src={product.images[img]} alt={product.name} fetchPriority="high" decoding="async" className="h-full w-full object-cover" />
            : <div className="grid h-full place-items-center text-muted-foreground">{product.name}</div>}
        </div>
        {product.images.length > 1 && (
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1" aria-label="Product images">
            {product.images.map((src, i) => (
              <button key={src} onClick={() => setImg(i)} aria-label={`Image ${i + 1}`} aria-pressed={i === img}
                className={`h-16 w-12 shrink-0 overflow-hidden rounded-md border-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${i === img ? "border-brand" : "border-transparent"}`}>
                <img src={src} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>
      <div>
        {product.brand ? <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{product.brand}</p> : null}
        <h1 className="mt-1 text-2xl font-bold">{product.name}</h1>
        <p className="mt-1 text-sm text-muted-foreground">SKU: {variant?.sku ?? product.sku}</p>
        <p className="mt-3 flex items-baseline gap-2">
          <span className="text-2xl font-bold">{formatMoney(variant?.price ?? product.price)}</span>
          {variant?.compareAtPrice ? <span className="text-muted-foreground line-through">{formatMoney(variant.compareAtPrice)}</span> : null}
          {off ? <span className="rounded bg-accent px-1.5 py-0.5 text-xs font-bold text-white">-{off}%</span> : null}
        </p>
        <p role="status" className={`mt-2 text-sm font-medium ${inStock ? "text-green-700 dark:text-green-400" : "text-accent"}`}>
          {comboMissing
            ? "This size and colour combination is not available. Please choose another size or colour."
            : inStock
              ? "In stock — cash on delivery available"
              : "Out of stock in this size / colour"}
        </p>
        {sizes.length > 0 && (
          <div className="mt-5">
            <p className="text-sm font-semibold">Size{size ? `: ${size}` : ""}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {sizes.map((s) => {
                const state = optionState(product.variants, "size", s);
                return (
                  <button key={s} disabled={state !== "available"} aria-pressed={size === s}
                    aria-label={state === "out-of-stock" ? `Size ${s}, out of stock` : `Size ${s}`}
                    onClick={() => { setSize(s); setQty(1); }}
                    className={optionCls(size === s, state)}>{s}</button>
                );
              })}
            </div>
          </div>
        )}
        {colours.length > 0 && (
          <div className="mt-5">
            <p className="text-sm font-semibold">Colour{colour ? `: ${colour}` : ""}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {colours.map((c) => {
                const state = optionState(product.variants, "colour", c);
                return (
                  <button key={c} disabled={state !== "available"} aria-pressed={colour === c}
                    aria-label={state === "out-of-stock" ? `Colour ${c}, out of stock` : `Colour ${c}`}
                    onClick={() => { setColour(c); setQty(1); }}
                    className={`${optionCls(colour === c, state)} rounded-full px-4`}>{c}</button>
                );
              })}
            </div>
          </div>
        )}
        <div className="mt-6 flex items-center gap-3">
          <div className="flex items-center rounded-full border border-border">
            <button aria-label="Decrease quantity" disabled={qty <= 1} onClick={() => setQty(Math.max(1, qty - 1))}
              className="grid min-h-11 min-w-11 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-40">−</button>
            <span className="min-w-6 text-center text-sm font-semibold" aria-live="polite">{qty}</span>
            <button aria-label="Increase quantity" disabled={qty >= maxQty} onClick={() => setQty(Math.min(maxQty, qty + 1))}
              className="grid min-h-11 min-w-11 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-40">+</button>
          </div>
          <button disabled={!inStock || !variant}
            onClick={(e) => variant && inStock && add({
              variantId: variant.id, productId: product.id, slug: product.slug, name: product.name,
              sku: variant.sku, size: variant.size, colour: variant.colour, price: variant.price,
              image: product.images[0] ?? "", qty: Math.min(qty, maxQty),
            }, e.currentTarget)}
            className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-brand py-3 text-sm font-semibold text-brand-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-50">
            <ShoppingBag size={17} /> {comboMissing ? "Combination unavailable" : inStock ? "Add to bag" : "Out of stock"}
          </button>
          <button aria-label="Add to wishlist" aria-pressed={wished} onClick={() => toggleWishlist(product.id)}
            className="grid min-h-11 min-w-11 place-items-center rounded-full border border-border focus-visible:outline-2 focus-visible:outline-brand">
            <Heart size={17} className={wished ? "fill-accent text-accent" : ""} />
          </button>
        </div>
        {product.description ? <p className="mt-6 whitespace-pre-line text-sm leading-6 text-muted-foreground">{product.description}</p> : null}
        {product.tags.length > 0 && <p className="mt-4 text-xs text-muted-foreground">Tags: {product.tags.join(", ")}</p>}
      </div>
    </div>
  );
}
