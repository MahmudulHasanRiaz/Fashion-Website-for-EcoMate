"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Heart } from "lucide-react";
import { ProductCard } from "@/components/storefront/ProductCard";
import { useCart } from "@/features/cart/CartProvider";
import { useSiteContent } from "@/components/storefront/SiteContentProvider";
import { PRODUCT_GRID, type ProductSummary } from "@/features/catalog/types";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { buttonClasses } from "@/components/ui/classes";
import { useToast } from "@/components/ui/toast";
import { alertCls, chipCls, containerWide } from "@/components/storefront/recipes";

interface VariantOption {
  id: string; sku: string; size: string | null; colour: string | null;
  price: number; inStock: boolean;
}

/**
 * Wishlist: count badge, saved order preserved, stale ids surfaced (not
 * silently vanished) with one-tap cleanup, and Add all to bag that only
 * adds single-option items — multi-size products are never silently
 * size-guessed; they stay for the shopper to choose on the card.
 */
export default function WishlistPage() {
  const { wishlist, toggleWishlist, add } = useCart();
  const content = useSiteContent();
  const toast = useToast();
  const [items, setItems] = useState<ProductSummary[] | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [addingAll, setAddingAll] = useState(false);
  const [addAllNote, setAddAllNote] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (!wishlist.length) {
      const t = requestAnimationFrame(() => { if (!cancelled) { setItems([]); setError(false); } });
      return () => { cancelled = true; cancelAnimationFrame(t); };
    }
    fetch(`/api/products?ids=${wishlist.join(",")}`)
      .then(async (r) => { if (!r.ok) throw new Error("bad"); return r.json(); })
      .then((d) => {
        if (cancelled) return;
        const found = (d.items ?? []) as ProductSummary[];
        // Keep the order the shopper saved them in, not API order.
        const order = new Map(wishlist.map((id, i) => [id, i]));
        found.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
        setItems(found); setError(false);
      })
      .catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, [wishlist, retry]);

  const staleIds = items ? wishlist.filter((id) => !items.some((p) => p.id === id)) : [];
  const addAll = async () => {
    if (!items?.length || addingAll) return;
    setAddingAll(true); setAddAllNote(null);
    let added = 0; let needChoice = 0; let unavailable = 0;
    // Cap the fan-out; wishlists beyond this add in the next tap.
    for (const p of items.slice(0, 30)) {
      if (!p.inStock) { unavailable++; continue; }
      try {
        const r = await fetch(`/api/products/${p.slug}/variants`);
        const d = r.ok ? await r.json() : { variants: [] };
        const variants = (d.variants ?? []) as VariantOption[];
        if (variants.length === 1 && variants[0]!.inStock) {
          const v = variants[0]!;
          add({
            variantId: v.id, productId: p.id, slug: p.slug, name: p.name, sku: v.sku,
            size: v.size, colour: v.colour, price: v.price, image: p.image, qty: 1,
          });
          added++;
        } else if (variants.some((v) => v.inStock)) needChoice++;
        else unavailable++;
      } catch { unavailable++; }
    }
    setAddingAll(false);
    const parts = [
      added ? `${added} added to bag` : null,
      needChoice ? `${needChoice} need a size/colour choice below` : null,
      unavailable ? `${unavailable} out of stock` : null,
    ].filter(Boolean);
    setAddAllNote(parts.length ? parts.join(" · ") : "Nothing could be added.");
    if (added) toast(`${added} ${added === 1 ? "item" : "items"} added to bag`, "success");
  };

  return (
    <div className={`${containerWide} py-4 sm:py-6`}>
      <div className="flex flex-wrap items-center gap-2.5">
        <h1 className="text-[1.375rem] font-bold leading-tight tracking-tight sm:text-2xl">Wishlist</h1>
        {wishlist.length > 0 && (
          <span aria-label={`${wishlist.length} saved items`}
            className="grid h-6 min-w-6 place-items-center rounded-md bg-surface px-1.5 text-sm font-semibold tabular-nums">
            {wishlist.length}
          </span>
        )}
      </div>
      {error ? (
        <div className={alertCls("danger", "mt-6 p-4 sm:p-5")} role="alert">
          <p className="font-semibold">Could not load your wishlist.</p>
          <p className="mt-1 text-muted-foreground">Your saved items are still on this device — check your connection and try again.</p>
          <button onClick={() => { setError(false); setItems(null); setRetry((n) => n + 1); }}
            className={buttonClasses("primary", "!h-10 mt-3 rounded-md")}>Try again</button>
        </div>
      ) : items === null ? (
        <div className={`mt-6 ${PRODUCT_GRID}`} role="status" aria-label="Loading wishlist">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i}>
              <Skeleton className="product-image w-full rounded-[2px] sm:rounded-md" />
              <div className="px-1.5 pt-1.5 sm:px-0 sm:pt-2">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="mt-1 h-4 w-1/3" />
              </div>
            </div>
          ))}
        </div>
      ) : items.length === 0 && staleIds.length === 0 ? (
        <div className="mt-6 grid gap-6">
          <EmptyState title={content.emptyWishlistTitle} body={content.emptyWishlistBody || undefined}
            actionHref="/shop" actionLabel="Browse products" />
          <nav aria-label="Start browsing" className="flex flex-wrap justify-center gap-2">
            <Link href="/shop" className={chipCls(false)}><Heart size={14} aria-hidden /> Shop all</Link>
            <Link href="/shop?sale=1" className={chipCls(false)}>Sale</Link>
            <Link href="/search" className={chipCls(false)}>Search</Link>
          </nav>
        </div>
      ) : (
        <>
          {staleIds.length > 0 && (
            <div className={alertCls("warning", "mt-4 flex flex-wrap items-center gap-3 p-3.5")} role="status">
              <p className="min-w-0 flex-1">
                {staleIds.length} saved {staleIds.length === 1 ? "item is" : "items are"} no longer available.
              </p>
              <button onClick={() => staleIds.forEach((id) => toggleWishlist(id))}
                className={buttonClasses("outline", "!h-10 shrink-0 rounded-md")}>
                Remove unavailable
              </button>
            </div>
          )}
          {items.length > 0 && (
            <>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <p className="min-w-0 flex-1 text-sm tabular-nums text-muted-foreground">
                  {items.length} saved {items.length === 1 ? "item" : "items"}
                </p>
                <button onClick={addAll} disabled={addingAll}
                  className={buttonClasses("primary", "!h-10 shrink-0 rounded-md px-4")}>
                  {addingAll ? "Adding…" : "Add all to bag"}
                </button>
              </div>
              {addAllNote && (
                <p className="mt-2 text-sm text-muted-foreground" role="status">{addAllNote}</p>
              )}
              <div className={`mt-4 ${PRODUCT_GRID}`}>{items.map((p) => <ProductCard key={p.id} product={p} />)}</div>
            </>
          )}
        </>
      )}
    </div>
  );
}
