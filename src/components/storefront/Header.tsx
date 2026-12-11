"use client";
import { useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Heart, Search, ShoppingBag, User } from "lucide-react";
import { useCart } from "@/features/cart/CartProvider";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { iconButtonCls } from "@/components/ui/classes";
const NAV = [
  { href: "/shop?category=women", label: "Women", category: "women" },
  { href: "/shop?category=men", label: "Men", category: "men" },
  { href: "/shop?category=kids", label: "Kids", category: "kids" },
];
export function Header({ storeName }: { storeName: string }) {
  const { count, setDrawerOpen } = useCart();
  const pathname = usePathname();
  // Read the query on the client (avoids a Suspense boundary in the layout)
  // so the active category/sale link can be highlighted.
  const query = useSyncExternalStore(
    () => () => {},
    () => window.location.search,
    () => "",
  );
  const params = new URLSearchParams(query);
  const activeCategory = pathname === "/shop" ? params.get("category") : null;
  const saleActive = pathname === "/shop" && params.get("sale") === "1";
  const iconCls = (active: boolean) => `${iconButtonCls} ${active ? "bg-surface" : ""}`;
  return (
    <header className="sticky top-0 z-(--z-sticky) border-b border-border bg-background/90 backdrop-blur print:hidden">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4 sm:gap-4">
        <Link href="/" className="min-w-0 truncate text-lg font-bold tracking-tight focus-visible:outline-2 focus-visible:outline-ring">{storeName}</Link>
        <nav className="ml-6 hidden gap-1 text-sm font-medium md:flex" aria-label="Categories">
          {NAV.map(({ href, label, category }) => (
            <Link key={href} href={href} aria-current={activeCategory === category ? "page" : undefined}
              className={`flex min-h-11 items-center rounded-full px-3 hover:underline focus-visible:outline-2 focus-visible:outline-ring ${activeCategory === category ? "bg-surface font-bold" : ""}`}>
              {label}
            </Link>
          ))}
          <Link href="/shop?sale=1" aria-current={saleActive ? "page" : undefined}
            className={`flex min-h-11 items-center rounded-full px-3 font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-ring ${saleActive ? "bg-surface" : ""}`}>
            Sale
          </Link>
        </nav>
        <div className="ml-auto flex items-center">
          <ThemeToggle />
          <Link href="/search" aria-label="Search" aria-current={pathname === "/search" ? "page" : undefined} className={iconCls(pathname === "/search")}><Search size={20} /></Link>
          <Link href="/wishlist" aria-label="Wishlist" aria-current={pathname === "/wishlist" ? "page" : undefined} className={`${iconCls(pathname === "/wishlist")} hidden md:grid`}><Heart size={20} /></Link>
          <Link href="/account" aria-label="Account" aria-current={pathname === "/account" ? "page" : undefined} className={`${iconCls(pathname === "/account")} hidden md:grid`}><User size={20} /></Link>
          <button data-cart-bag aria-label={`Bag, ${count} items`} onClick={() => setDrawerOpen(true)} className={`relative ${iconCls(false)}`}>
            <ShoppingBag size={20} />
            {count > 0 ? <span className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-0.5 text-[10px] font-bold text-accent-foreground">{count}</span> : null}
          </button>
        </div>
      </div>
    </header>
  );
}
