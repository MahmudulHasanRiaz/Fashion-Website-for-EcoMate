"use client";
import Link from "next/link";
import { useEffect, useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ShoppingBag, X, Zap } from "lucide-react";
import type { ProductSummary } from "@/features/catalog/types";
import { formatMoney } from "@/lib/money";
import { useCart } from "@/features/cart/CartProvider";
import { buttonClasses } from "@/components/ui/classes";
import { sortSizes, sortVariantsBySize } from "./size-order";
import { initialVariantChoice, priceRange } from "@/features/checkout/ux";
import { ColourChip } from "./ColourChip";

export interface SheetVariant {
  id: string;
  sku: string;
  size: string | null;
  colour: string | null;
  price: number;
  inStock: boolean;
  image?: string | null;
}

/** Quick-add variant sheet: separate Size and Colour groups mirroring the
 *  PDP (no combined "M/Black" grid), no size preselect when there is a
 *  real choice, Add to bag + Order now. Split into its own chunk
 *  (next/dynamic in ProductCard). */
export function QuickAddSheet({
  product,
  onClose,
}: {
  product: ProductSummary;
  onClose: () => void;
}) {
  const uid = useId().replace(/[:]/g, "");
  const { add, currencySymbol } = useCart();
  const router = useRouter();
  const [variants, setVariants] = useState<SheetVariant[] | null>(null);
  const [size, setSize] = useState<string | null>(null);
  const [colour, setColour] = useState<string | null>(null);
  const [sizePrompt, setSizePrompt] = useState(false);
  useEffect(() => {
    let live = true;
    fetch(`/api/products/${product.slug}/variants`)
      .then((r) => r.json())
      .then((d: { variants?: SheetVariant[] }) => {
        if (!live) return;
        const vs = sortVariantsBySize(d.variants ?? []);
        setVariants(vs);
        const choice = initialVariantChoice(
          vs.map((v) => ({
            size: v.size,
            colour: v.colour,
            stockStatus: v.inStock ? "in_stock" : "out_of_stock",
          })),
        );
        setSize(choice.size);
        setColour(choice.colour);
      })
      .catch(() => {
        if (live) setVariants([]);
      });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      live = false;
      document.removeEventListener("keydown", onKey);
    };
  }, [product.slug, onClose]);

  const sizes = useMemo(
    () => sortSizes([...new Set((variants ?? []).map((v) => v.size).filter(Boolean))] as string[]),
    [variants],
  );
  const colours = useMemo(
    () => [...new Set((variants ?? []).map((v) => v.colour).filter(Boolean))] as string[],
    [variants],
  );
  const pendingSize = sizes.length > 1 && !size;
  const variant =
    (variants ?? []).find((v) => (v.size ?? null) === size && (v.colour ?? null) === colour) ??
    null;
  const anyInStock = (variants ?? []).some((v) => v.inStock);
  const range = priceRange(
    (variants ?? []).map((v) => ({
      size: v.size,
      colour: v.colour,
      price: v.price,
      stockStatus: v.inStock ? "in_stock" : "out_of_stock",
    })),
  );
  const priceLabel = variant
    ? formatMoney(variant.price as typeof product.price, currencySymbol)
    : range && range.min !== range.max
      ? `${formatMoney(range.min as typeof product.price, currencySymbol)} – ${formatMoney(range.max as typeof product.price, currencySymbol)}`
      : formatMoney(product.price, currencySymbol);

  const colourImage = (c: string) =>
    (variants ?? []).find((v) => v.colour === c && v.image)?.image ?? null;
  const headerImage = (colour ? colourImage(colour) : null) ?? product.image;
  const optionAvailable = (dim: "size" | "colour", value: string) =>
    (variants ?? []).some((v) => v[dim] === value && v.inStock);

  function act(el: HTMLElement, orderNow: boolean) {
    if (pendingSize) {
      setSizePrompt(true);
      return;
    }
    if (!variant || !variant.inStock) return;
    add(
      {
        variantId: variant.id,
        productId: product.id,
        slug: product.slug,
        name: product.name,
        sku: variant.sku,
        size: variant.size,
        colour: variant.colour,
        price: variant.price as typeof product.price,
        image: variant.image ?? (variant.colour ? colourImage(variant.colour) : null) ?? product.image,
        qty: 1,
      },
      el,
    );
    onClose();
    if (orderNow) router.push("/checkout");
  }

  const optionCls = (selected: boolean, available: boolean) =>
    `min-h-10 min-w-0 rounded-md border px-2 py-1.5 text-sm font-medium [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
      selected
        ? "border-brand bg-brand text-brand-foreground"
        : "border-border hover:border-border-strong"
    } ${available ? "" : "text-muted-foreground line-through opacity-60"} disabled:cursor-not-allowed`;

  return (
    <div
      className="fixed inset-0 z-(--z-dialog)"
      role="dialog"
      aria-modal="true"
      aria-label={`Quick add ${product.name}`}
    >
      <button
        aria-label="Close"
        className="animate-fade absolute inset-0 bg-black/55"
        onClick={onClose}
      />
      <div className="absolute inset-x-0 bottom-0 box-border max-h-[85dvh] w-full overflow-y-auto overflow-x-hidden rounded-t-lg bg-background p-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:p-4 sm:inset-x-auto sm:left-1/2 sm:top-1/2 sm:bottom-auto sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-lg">
        <div className="flex items-start gap-3">
          {headerImage ? (
            <img
              src={headerImage}
              alt=""
              className="product-image w-14 shrink-0 rounded-md object-cover"
            />
          ) : (
            <span aria-hidden className="product-image w-14 shrink-0 rounded-md bg-surface" />
          )}
          <div className="min-w-0 flex-1">
            <p className="font-bold leading-snug [overflow-wrap:anywhere]">{product.name}</p>
            <p className="mt-0.5 text-sm font-semibold tabular-nums">{priceLabel}</p>
            <p role="status" className="mt-0.5 text-xs text-muted-foreground">
              {variants === null
                ? "Loading options…"
                : !anyInStock
                  ? "Out of stock"
                  : pendingSize
                    ? "Select your size"
                    : variant && !variant.inStock
                      ? "Out of stock in this combination"
                      : !variant
                        ? "This combination is not available"
                        : "In stock"}
            </p>
          </div>
          <button
            aria-label="Close"
            onClick={onClose}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-md hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring"
          >
            <X size={18} />
          </button>
        </div>

        {variants !== null && variants.length === 0 ? (
          <p className="py-3 text-sm text-muted-foreground">No options available.</p>
        ) : (
          <>
            {sizes.length > 0 && (
              <div
                className={`mt-3 ${sizePrompt && pendingSize ? "-mx-2 rounded-md p-2 ring-2 ring-warning" : ""}`}
              >
                <p className="text-sm font-semibold" id={`${uid}-size-label`}>
                  Size{size ? `: ${size}` : sizes.length > 1 ? " — please select" : ""}
                </p>
                {sizePrompt && pendingSize ? (
                  <p role="alert" className="mt-1 text-sm font-semibold text-warning">
                    Please select a size first
                  </p>
                ) : null}
                <div
                  className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(3.75rem,1fr))] gap-2"
                  role="group"
                  aria-labelledby={`${uid}-size-label`}
                >
                  {sizes.map((s) => {
                    const available = optionAvailable("size", s);
                    return (
                      <button
                        key={s}
                        disabled={!available}
                        aria-pressed={size === s}
                        aria-label={available ? `Size ${s}` : `Size ${s}, out of stock`}
                        onClick={() => {
                          setSize(s);
                          setSizePrompt(false);
                        }}
                        className={optionCls(size === s, available)}
                      >
                        {s}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {colours.length > 0 && (
              <div className="mt-3">
                <p className="text-sm font-semibold" id={`${uid}-colour-label`}>
                  Colour{colour ? `: ${colour}` : ""}
                </p>
                <div
                  className="mt-2 flex flex-wrap gap-2"
                  role="group"
                  aria-labelledby={`${uid}-colour-label`}
                >
                  {colours.map((c) => (
                    <ColourChip
                      key={c}
                      colour={c}
                      image={colourImage(c)}
                      selected={colour === c}
                      disabled={!optionAvailable("colour", c)}
                      onClick={() => setColour(c)}
                    />
                  ))}
                </div>
              </div>
            )}
            <div className="mt-4 flex gap-2.5">
              <button
                disabled={
                  variants === null || !anyInStock || (Boolean(variant) && !variant!.inStock)
                }
                onClick={(e) => act(e.currentTarget, false)}
                className={buttonClasses("outline", "min-w-0 flex-1")}
              >
                <ShoppingBag size={16} aria-hidden className="shrink-0" /> Add to bag
              </button>
              <button
                disabled={
                  variants === null || !anyInStock || (Boolean(variant) && !variant!.inStock)
                }
                onClick={(e) => act(e.currentTarget, true)}
                className={buttonClasses("primary", "min-w-0 flex-1")}
              >
                <Zap size={16} aria-hidden className="shrink-0" /> Order now
              </button>
            </div>
          </>
        )}
        <Link
          href={`/product/${product.slug}`}
          onClick={onClose}
          className="mt-1 inline-flex min-h-10 items-center text-sm font-semibold underline underline-offset-2"
        >
          View full details
        </Link>
      </div>
    </div>
  );
}
