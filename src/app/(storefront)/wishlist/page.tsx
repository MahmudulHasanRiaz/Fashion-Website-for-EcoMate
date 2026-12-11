"use client";
import { useEffect, useState } from "react";
import { ProductCard } from "@/components/storefront/ProductCard";
import { useCart } from "@/features/cart/CartProvider";
import { PRODUCT_GRID, type ProductSummary } from "@/features/catalog/types";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { buttonClasses } from "@/components/ui/classes";
import { alertCls, containerWide } from "@/components/storefront/recipes";
export default function WishlistPage() {
  const { wishlist } = useCart();
  const [items, setItems] = useState<ProductSummary[] | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let cancelled = false;
    if (!wishlist.length) {
      const t = requestAnimationFrame(() => { if (!cancelled) { setItems([]); setError(false); } });
      return () => { cancelled = true; cancelAnimationFrame(t); };
    }
    fetch(`/api/products?ids=${wishlist.join(",")}`)
      .then(async (r) => { if (!r.ok) throw new Error("bad"); return r.json(); })
      .then((d) => { if (!cancelled) { setItems(d.items ?? []); setError(false); } })
      .catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, [wishlist, retry]);
  return (
    <div className={`${containerWide} py-4 sm:py-6`}>
      <h1 className="font-bold">Wishlist</h1>
      {error ? (
        <div className={alertCls("danger", "mt-6 p-4 sm:p-5")} role="alert">
          <p className="font-semibold">Could not load your wishlist.</p>
          <p className="mt-1 text-muted-foreground">Your saved items are still on this device — check your connection and try again.</p>
          <button onClick={() => { setError(false); setItems(null); setRetry((n) => n + 1); }}
            className={buttonClasses("primary", "mt-3")}>Try again</button>
        </div>
      ) : items === null ? (
        <div className={`mt-6 ${PRODUCT_GRID}`} role="status" aria-label="Loading wishlist">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i}>
              <Skeleton className="product-image w-full rounded-lg" />
              <div className="pt-1.5"><Skeleton className="h-5 w-3/4" /><Skeleton className="mt-1 h-5 w-1/3" /></div>
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="mt-6">
          <EmptyState title="Nothing saved yet" body="Tap the heart on any product to keep it here."
            actionHref="/shop" actionLabel="Browse products" />
        </div>
      ) : (
        <>
          <p className="mt-1 text-sm tabular-nums text-muted-foreground">{items.length} saved {items.length === 1 ? "item" : "items"}</p>
          <div className={`mt-4 ${PRODUCT_GRID}`}>{items.map((p) => <ProductCard key={p.id} product={p} />)}</div>
        </>
      )}
    </div>
  );
}
