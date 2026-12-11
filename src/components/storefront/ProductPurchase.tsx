"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Banknote, Heart, RotateCcw, ShoppingBag, Truck, X, ZoomIn } from "lucide-react";
import type { ProductDetail } from "@/server/catalog/queries";
import { formatMoney, discountPercent } from "@/lib/money";
import { useCart } from "@/features/cart/CartProvider";
import {
  findVariant, firstInStockVariant, maxBuyQty, optionState, variantInStock,
} from "@/features/catalog/variant-selection";
import { isMultiColour, swatchColour } from "@/features/catalog/colour-swatch";
import { buttonClasses } from "@/components/ui/classes";
import { RichText } from "./RichText";
import { qtyBtnCls, qtyCountCls } from "./recipes";
import { sortSizes, sortVariantsBySize } from "./size-order";
import { track } from "./track";
import { PDP_SIZES, srcSetFor } from "@/lib/image";

export interface PurchaseInfo {
  codEnabled: boolean; freeDeliveryMin: number;
  sizeChart?: React.ReactNode;
}

export function ProductPurchase({ product, info }: { product: ProductDetail; info: PurchaseInfo }) {
  const { add, wishlist, toggleWishlist, currencySymbol } = useCart();
  // Canonical size order (S, M, L, XL…), not SQL alphabetical (L, M, S, XL);
  // the default selection is the first in-stock variant in that same order,
  // so the preselected size/price always match the first option shown.
  const sortedVariants = useMemo(() => sortVariantsBySize(product.variants), [product]);
  const sizes = useMemo(() => sortSizes([...new Set(product.variants.map((v) => v.size).filter(Boolean))] as string[]), [product]);
  const colours = useMemo(() => [...new Set(sortedVariants.map((v) => v.colour).filter(Boolean))] as string[], [sortedVariants]);
  const initial = useMemo(() => firstInStockVariant(sortedVariants), [sortedVariants]);
  const [size, setSize] = useState<string | null>(initial?.size ?? null);
  const [colour, setColour] = useState<string | null>(initial?.colour ?? null);
  const [qty, setQty] = useState(1);
  const [img, setImg] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [ctaVisible, setCtaVisible] = useState(true);
  const galleryRef = useRef<HTMLDivElement>(null);
  const ctaRef = useRef<HTMLDivElement>(null);
  // Exact combination only — never fall back to a different variant.
  const variant = findVariant(product.variants, size, colour);
  const comboMissing = product.variants.length > 0 && !variant;
  const inStock = variant ? variantInStock(variant) : false;
  const maxQty = variant ? maxBuyQty(variant) : 1;
  const off = variant ? discountPercent(variant.price, variant.compareAtPrice) : null;
  const wished = wishlist.includes(product.id);
  const lowStock = inStock && variant && variant.stockQty > 0 && variant.stockQty <= 5;

  const viewedRef = useRef("");
  useEffect(() => {
    if (viewedRef.current === product.id) return;
    viewedRef.current = product.id;
    const v = initial ?? product.variants[0];
    track("ViewContent", [{ sku: v?.sku ?? product.sku, name: product.name, pricePoisha: v?.price ?? product.price, qty: 1 }]);
  }, [product, initial]);
  useEffect(() => {
    const el = ctaRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => setCtaVisible(Boolean(e?.isIntersecting)), { threshold: 0.2 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  useEffect(() => {
    if (!zoomOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setZoomOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; document.removeEventListener("keydown", onKey); };
  }, [zoomOpen]);

  const goToImage = (i: number) => {
    setImg(i);
    galleryRef.current?.scrollTo({ left: i * galleryRef.current.clientWidth, behavior: "smooth" });
  };
  const addToBag = (el: HTMLElement | null) => {
    if (!variant || !inStock) return;
    add({
      variantId: variant.id, productId: product.id, slug: product.slug, name: product.name,
      sku: variant.sku, size: variant.size, colour: variant.colour, price: variant.price,
      image: product.images[0] ?? "", qty: Math.min(qty, maxQty),
    }, el);
  };
  const ctaLabel = comboMissing ? "Combination unavailable" : inStock ? "Add to bag" : "Out of stock";
  const sizeCls = (selected: boolean, state: string) =>
    `min-h-11 min-w-11 rounded-md border px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
      selected ? "border-brand bg-brand text-brand-foreground" : "border-border hover:border-border-strong"
    } ${state === "out-of-stock" ? "text-muted-foreground line-through opacity-60" : ""} disabled:cursor-not-allowed`;
  const accordionCls = "border-t border-border";
  const summaryCls = "flex min-h-11 cursor-pointer list-none items-center justify-between py-2 font-semibold [&::-webkit-details-marker]:hidden";

  return (
    <div className="grid gap-5 pb-24 md:grid-cols-2 md:gap-8 md:pb-0 lg:grid-cols-[minmax(0,34rem)_1fr] lg:gap-10">
      <div className="min-w-0 self-start lg:sticky lg:top-20">
        <div className="relative">
          <div ref={galleryRef}
            onScroll={(e) => setImg(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}
            className="-mx-4 flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] sm:mx-0 sm:rounded-lg [&::-webkit-scrollbar]:hidden"
            aria-label="Product images">
            {(product.images.length ? product.images : [""]).map((src, i) => (
              <div key={src || i} className="product-image relative w-full shrink-0 snap-center overflow-hidden bg-surface">
                {src
                  ? <img src={src} srcSet={srcSetFor(src, [480, 640, 828, 1080, 1280])} sizes={PDP_SIZES} alt={i === 0 ? product.name : `${product.name} — image ${i + 1}`}
                      fetchPriority={i === 0 ? "high" : undefined} loading={i === 0 ? undefined : "lazy"}
                      decoding="async" className="absolute inset-0 h-full w-full object-cover" />
                  : <div className="grid h-full place-items-center px-6 text-center text-muted-foreground">{product.name}</div>}
              </div>
            ))}
          </div>
          {product.images.length > 0 && (
            <button aria-label="Zoom image" onClick={() => { setZoomOpen(true); setZoomed(false); }}
              className="absolute bottom-3 right-3 grid min-h-11 min-w-11 place-items-center rounded-full bg-background/90 hover:bg-background focus-visible:outline-2 focus-visible:outline-ring">
              <ZoomIn size={18} aria-hidden />
            </button>
          )}
          {product.images.length > 1 && (
            <span className="absolute bottom-3 left-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold tabular-nums text-white">
              {img + 1} / {product.images.length}
            </span>
          )}
        </div>
        {product.images.length > 1 && (
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1" aria-label="Choose image">
            {product.images.map((src, i) => (
              <button key={src} onClick={() => goToImage(i)} aria-label={`Image ${i + 1}`} aria-pressed={i === img}
                className={`h-16 w-12 shrink-0 overflow-hidden rounded-md border-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${i === img ? "border-brand" : "border-transparent"}`}>
                <img src={src} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>

      <div>
        {product.brand ? <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{product.brand}</p> : null}
        <h1 className="mt-1 font-bold">{product.name}</h1>
        <p className="mt-2 flex flex-wrap items-baseline gap-2 tabular-nums">
          <span className="text-2xl font-bold">{formatMoney(variant?.price ?? product.price, currencySymbol)}</span>
          {variant?.compareAtPrice ? <span className="text-muted-foreground line-through">{formatMoney(variant.compareAtPrice, currencySymbol)}</span> : null}
          {off ? <span className="rounded bg-accent px-1.5 py-0.5 text-xs font-bold text-accent-foreground">-{off}%</span> : null}
        </p>
        <p role="status" className={`mt-2 text-sm font-medium tabular-nums ${inStock ? "text-success" : "text-danger"}`}>
          {comboMissing
            ? "This size and colour combination is not available. Please choose another size or colour."
            : inStock
              ? lowStock ? `Only ${variant!.stockQty} left in this size / colour` : "In stock — ready to dispatch"
              : "Out of stock in this size / colour"}
        </p>

        {sizes.length > 0 && (
          <div className="mt-5">
            <p className="text-sm font-semibold" id="pdp-size-label">Size{size ? `: ${size}` : ""}</p>
            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-labelledby="pdp-size-label">
              {sizes.map((s) => {
                const state = optionState(product.variants, "size", s);
                return (
                  <button key={s} disabled={state !== "available"} aria-pressed={size === s}
                    aria-label={state === "out-of-stock" ? `Size ${s}, out of stock` : `Size ${s}`}
                    onClick={() => { setSize(s); setQty(1); }}
                    className={sizeCls(size === s, state)}>{s}</button>
                );
              })}
            </div>
            {info.sizeChart ? (
              <details className="mt-2">
                <summary className="flex min-h-11 cursor-pointer list-none items-center text-sm font-semibold underline [&::-webkit-details-marker]:hidden">
                  Size chart ▾
                </summary>
                <div className="pb-2">{info.sizeChart}</div>
              </details>
            ) : null}
          </div>
        )}

        {colours.length > 0 && (
          <div className="mt-5">
            <p className="text-sm font-semibold" id="pdp-colour-label">Colour{colour ? `: ${colour}` : ""}</p>
            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-labelledby="pdp-colour-label">
              {colours.map((c) => {
                const state = optionState(product.variants, "colour", c);
                const hex = swatchColour(c);
                const selected = colour === c;
                return (
                  <button key={c} disabled={state !== "available"} aria-pressed={selected}
                    aria-label={state === "out-of-stock" ? `Colour ${c}, out of stock` : `Colour ${c}`}
                    title={c}
                    onClick={() => { setColour(c); setQty(1); }}
                    className={`grid h-11 w-11 place-items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed ${state === "out-of-stock" ? "opacity-50" : ""}`}>
                    <span aria-hidden
                      className={`relative grid h-8 w-8 place-items-center overflow-hidden rounded-full border text-xs font-bold ${
                        selected ? "ring-2 ring-brand ring-offset-2 ring-offset-background" : "border-border-strong"}`}
                      style={isMultiColour(c)
                        ? { background: "conic-gradient(#dc2626,#facc15,#1e7d46,#2563eb,#7c3aed,#dc2626)" }
                        : hex ? { background: hex } : undefined}>
                      {!hex && !isMultiColour(c) ? c.slice(0, 1).toUpperCase() : null}
                      {state === "out-of-stock" ? (
                        <span className="absolute inset-0" style={{ background: "linear-gradient(to top right, transparent 46%, var(--danger) 46%, var(--danger) 54%, transparent 54%)" }} />
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div ref={ctaRef} className="mt-6 flex items-center gap-3">
          <div className="flex shrink-0 items-center gap-1">
            <button aria-label="Decrease quantity" disabled={qty <= 1} onClick={() => setQty(Math.max(1, qty - 1))}
              className={qtyBtnCls}>−</button>
            <span className={qtyCountCls} aria-live="polite" aria-label={`Quantity ${qty}`}>{qty}</span>
            <button aria-label="Increase quantity" disabled={qty >= maxQty} onClick={() => setQty(Math.min(maxQty, qty + 1))}
              className={qtyBtnCls}>+</button>
          </div>
          <button disabled={!inStock || !variant} onClick={(e) => addToBag(e.currentTarget)}
            className={buttonClasses("primary", "min-w-0 flex-1")}>
            <ShoppingBag size={16} aria-hidden className="shrink-0" />
            <span className="truncate">{ctaLabel}</span>
          </button>
          <button aria-label={wished ? "Remove from wishlist" : "Add to wishlist"} aria-pressed={wished}
            onClick={() => toggleWishlist(product.id)}
            className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-full border border-border hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
            <Heart size={16} className={wished ? "fill-accent text-accent" : ""} />
          </button>
        </div>
        {qty >= maxQty && inStock && variant && variant.stockQty > 0 ? (
          <p className="mt-2 text-xs text-muted-foreground">Maximum available quantity selected.</p>
        ) : null}

        <ul className="mt-6 divide-y divide-border border-y border-border text-sm tabular-nums">
          <li className="flex items-center gap-2.5 py-2.5"><Truck size={16} aria-hidden className="shrink-0 text-muted-foreground" />
            Delivery all over Bangladesh{info.freeDeliveryMin > 0 ? ` · free over ${formatMoney(info.freeDeliveryMin, currencySymbol)}` : ""}</li>
          {info.codEnabled ? (
            <li className="flex items-center gap-2.5 py-2.5"><Banknote size={16} aria-hidden className="shrink-0 text-muted-foreground" />
              Cash on delivery — pay when your parcel arrives</li>
          ) : null}
          <li className="flex items-center gap-2.5 py-2.5"><RotateCcw size={16} aria-hidden className="shrink-0 text-muted-foreground" />
            Easy size exchange within 7 days</li>
        </ul>

        <div className="mt-6">
          {product.description ? (
            <details open className={accordionCls}>
              <summary className={summaryCls}>Description <span aria-hidden className="text-muted-foreground">▾</span></summary>
              <div className="pb-4 text-sm"><RichText body={product.description} /></div>
            </details>
          ) : null}
          <details className={accordionCls}>
            <summary className={summaryCls}>Details <span aria-hidden className="text-muted-foreground">▾</span></summary>
            <dl className="grid gap-1.5 pb-4 text-sm [overflow-wrap:anywhere]">
              <div className="flex gap-2"><dt className="w-24 shrink-0 text-muted-foreground">SKU</dt><dd>{variant?.sku ?? product.sku}</dd></div>
              {product.brand ? <div className="flex gap-2"><dt className="w-24 shrink-0 text-muted-foreground">Brand</dt><dd>{product.brand}</dd></div> : null}
              {product.category ? <div className="flex gap-2"><dt className="w-24 shrink-0 text-muted-foreground">Category</dt><dd>{product.category}</dd></div> : null}
              {product.tags.length > 0 ? <div className="flex gap-2"><dt className="w-24 shrink-0 text-muted-foreground">Tags</dt><dd>{product.tags.join(", ")}</dd></div> : null}
            </dl>
          </details>
          <details className={`${accordionCls} border-b`}>
            <summary className={summaryCls}>Delivery &amp; returns <span aria-hidden className="text-muted-foreground">▾</span></summary>
            <div className="grid gap-2 pb-4 text-sm text-muted-foreground">
              <p>Inside Dhaka usually 1–2 working days, outside Dhaka 2–4 working days after confirmation.</p>
              <p>Size exchange within 7 days with tags intact. Damaged or wrong items are replaced or refunded.</p>
              <p className="flex flex-wrap gap-x-4">
                <Link href="/pages/shipping-and-delivery" className="inline-flex min-h-11 items-center font-semibold text-foreground underline">Shipping policy</Link>
                <Link href="/pages/returns-and-refunds" className="inline-flex min-h-11 items-center font-semibold text-foreground underline">Returns &amp; refunds</Link>
              </p>
            </div>
          </details>
        </div>
      </div>

      {/* Sticky mobile add-to-bag (above bottom nav, hides when main CTA visible) */}
      {!ctaVisible && (
        <div className="fixed inset-x-0 bottom-(--bottom-nav-h) z-(--z-sticky) border-t border-border bg-background/95 px-4 py-2.5 backdrop-blur md:hidden print:hidden">
          <div className="flex items-center gap-3">
            <p className="min-w-0">
              <span className="block truncate text-xs text-muted-foreground">{[size, colour].filter(Boolean).join(" · ") || product.name}</span>
              <span className="block font-bold leading-tight tabular-nums">{formatMoney((variant?.price ?? product.price) * qty, currencySymbol)}</span>
            </p>
            <button disabled={!inStock || !variant} onClick={(e) => addToBag(e.currentTarget)}
              className={buttonClasses("primary", "min-w-0 flex-1")}>
              <ShoppingBag size={16} aria-hidden className="shrink-0" />
              <span className="truncate">{ctaLabel}</span>
            </button>
          </div>
        </div>
      )}

      {zoomOpen && product.images[img] && (
        <div role="dialog" aria-modal="true" aria-label={`${product.name} image zoom`}
          className="fixed inset-0 z-(--z-dialog) grid place-items-center bg-black/90 p-4">
          <button aria-label="Close zoom" onClick={() => setZoomOpen(false)}
            className="absolute right-4 top-4 grid min-h-11 min-w-11 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white">
            <X size={20} aria-hidden />
          </button>
          <div className="max-h-full overflow-auto">
            <img src={product.images[img]} alt={product.name}
              onClick={() => setZoomed((z) => !z)}
              className={`max-h-[86svh] w-auto cursor-zoom-in rounded-lg object-contain transition-transform duration-(--motion-base) motion-reduce:transition-none ${zoomed ? "scale-150 cursor-zoom-out" : ""}`} />
          </div>
          <p className="absolute bottom-4 text-xs text-white/70">Tap image to {zoomed ? "zoom out" : "zoom in"}</p>
        </div>
      )}
    </div>
  );
}
