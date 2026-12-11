"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ProductCard } from "@/components/storefront/ProductCard";
import { useCart } from "@/features/cart/CartProvider";
import type { ProductSummary } from "@/features/catalog/types";
export default function WishlistPage() {
  const { wishlist } = useCart();
  const [items, setItems] = useState<ProductSummary[]>([]);
  useEffect(() => {
    if (!wishlist.length) { const t = requestAnimationFrame(() => setItems([])); return () => cancelAnimationFrame(t); }
    fetch(`/api/products?ids=${wishlist.join(",")}`).then((r) => r.json()).then((d) => setItems(d.items ?? [])).catch(() => setItems([]));
  }, [wishlist]);
  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <h1 className="text-2xl font-bold">Wishlist</h1>
      {items.length === 0
        ? <p className="py-16 text-center text-muted-foreground">Nothing saved yet. <Link href="/shop" className="font-medium underline">Browse products</Link></p>
        : <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">{items.map((p) => <ProductCard key={p.id} product={p} />)}</div>}
    </div>
  );
}
