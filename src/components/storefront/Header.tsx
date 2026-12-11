"use client";
import Link from "next/link";
import { Heart, Search, ShoppingBag, User } from "lucide-react";
import { useCart } from "@/features/cart/CartProvider";
export function Header({ storeName }: { storeName: string }) {
  const { count, setDrawerOpen } = useCart();
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4">
        <Link href="/" className="text-lg font-bold tracking-tight">{storeName}</Link>
        <nav className="ml-6 hidden gap-5 text-sm font-medium md:flex">
          <Link href="/shop?category=women" className="hover:underline">Women</Link>
          <Link href="/shop?category=men" className="hover:underline">Men</Link>
          <Link href="/shop?category=kids" className="hover:underline">Kids</Link>
          <Link href="/shop?sale=1" className="font-semibold text-accent">Sale</Link>
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <Link href="/search" aria-label="Search" className="rounded-full p-2 hover:bg-surface"><Search size={20} /></Link>
          <Link href="/wishlist" aria-label="Wishlist" className="hidden rounded-full p-2 hover:bg-surface md:block"><Heart size={20} /></Link>
          <Link href="/account" aria-label="Account" className="hidden rounded-full p-2 hover:bg-surface md:block"><User size={20} /></Link>
          <button data-cart-bag aria-label="Bag" onClick={() => setDrawerOpen(true)} className="relative rounded-full p-2 hover:bg-surface">
            <ShoppingBag size={20} />
            {count > 0 ? <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-0.5 text-[10px] font-bold text-white">{count}</span> : null}
          </button>
        </div>
      </div>
    </header>
  );
}
