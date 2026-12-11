"use client";
import { useMemo, useState } from "react";
import { Heart, ShoppingBag } from "lucide-react";
import type { ProductDetail } from "@/server/catalog/queries";
import { formatMoney, discountPercent } from "@/lib/money";
import { useCart } from "@/features/cart/CartProvider";

export function ProductPurchase({ product }: { product: ProductDetail }) {
  const { add, wishlist, toggleWishlist } = useCart();
  const sizes = useMemo(() => [...new Set(product.variants.map((v) => v.size).filter(Boolean))] as string[], [product]);
  const colours = useMemo(() => [...new Set(product.variants.map((v) => v.colour).filter(Boolean))] as string[], [product]);
  const [size, setSize] = useState<string | null>(sizes[0] ?? null);
  const [colour, setColour] = useState<string | null>(colours[0] ?? null);
  const [qty, setQty] = useState(1);
  const [img, setImg] = useState(0);
  const variant = product.variants.find((v) => (v.size ?? null) === size && (v.colour ?? null) === colour) ?? product.variants[0];
  const inStock = variant ? variant.stockStatus === "in_stock" && variant.stockQty > 0 : false;
  const off = variant ? discountPercent(variant.price, variant.compareAtPrice) : null;
  const wished = wishlist.includes(product.id);
  return (
    <div className="grid gap-8 md:grid-cols-2">
      <div>
        <div className="product-image overflow-hidden rounded-xl bg-surface">
          {product.images[img]
            ? <img src={product.images[img]} alt={product.name} fetchPriority="high" decoding="async" className="h-full w-full object-cover" />
            : <div className="grid h-full place-items-center text-muted-foreground">{product.name}</div>}
        </div>
        {product.images.length > 1 && (
          <div className="mt-3 flex gap-2">
            {product.images.map((src, i) => (
              <button key={src} onClick={() => setImg(i)} aria-label={`Image ${i + 1}`}
                className={`h-16 w-12 overflow-hidden rounded-md border-2 ${i === img ? "border-brand" : "border-transparent"}`}>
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
        <p className={`mt-2 text-sm font-medium ${inStock ? "text-green-700 dark:text-green-400" : "text-accent"}`}>
          {inStock ? "In stock — cash on delivery available" : "Out of stock"}
        </p>
        {sizes.length > 0 && (
          <div className="mt-5">
            <p className="text-sm font-semibold">Size</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {sizes.map((s) => (
                <button key={s} onClick={() => setSize(s)}
                  className={`min-w-11 rounded-md border px-3 py-2 text-sm font-medium ${size === s ? "border-brand bg-brand text-brand-foreground" : "border-border"}`}>{s}</button>
              ))}
            </div>
          </div>
        )}
        {colours.length > 0 && (
          <div className="mt-5">
            <p className="text-sm font-semibold">Colour: {colour}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {colours.map((c) => (
                <button key={c} onClick={() => setColour(c)}
                  className={`rounded-full border px-3.5 py-1.5 text-sm font-medium ${colour === c ? "border-brand bg-brand text-brand-foreground" : "border-border"}`}>{c}</button>
              ))}
            </div>
          </div>
        )}
        <div className="mt-6 flex items-center gap-3">
          <div className="flex items-center rounded-full border border-border">
            <button aria-label="Decrease quantity" onClick={() => setQty(Math.max(1, qty - 1))} className="px-3 py-2.5">−</button>
            <span className="min-w-6 text-center text-sm font-semibold">{qty}</span>
            <button aria-label="Increase quantity" onClick={() => setQty(qty + 1)} className="px-3 py-2.5">+</button>
          </div>
          <button disabled={!inStock || !variant}
            onClick={(e) => variant && add({
              variantId: variant.id, productId: product.id, slug: product.slug, name: product.name,
              sku: variant.sku, size: variant.size, colour: variant.colour, price: variant.price,
              image: product.images[0] ?? "", qty,
            }, e.currentTarget)}
            className="flex flex-1 items-center justify-center gap-2 rounded-full bg-brand py-3 text-sm font-semibold text-brand-foreground disabled:opacity-50">
            <ShoppingBag size={17} /> Add to bag
          </button>
          <button aria-label="Add to wishlist" onClick={() => toggleWishlist(product.id)} className="rounded-full border border-border p-3">
            <Heart size={17} className={wished ? "fill-accent text-accent" : ""} />
          </button>
        </div>
        {product.description ? <p className="mt-6 text-sm leading-6 text-muted-foreground">{product.description}</p> : null}
        {product.tags.length > 0 && <p className="mt-4 text-xs text-muted-foreground">Tags: {product.tags.join(", ")}</p>}
      </div>
    </div>
  );
}
