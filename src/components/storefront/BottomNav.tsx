"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Heart, Home, LayoutGrid, Search, ShoppingBag, User } from "lucide-react";
import { useCart } from "@/features/cart/CartProvider";

export function BottomNav() {
  const pathname = usePathname();
  const { count, setDrawerOpen, drawerOpen } = useCart();
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));
  const items = [
    { href: "/", label: "Home", Icon: Home },
    { href: "/shop", label: "Shop", Icon: LayoutGrid },
    { href: "/search", label: "Search", Icon: Search },
    { href: "/wishlist", label: "Wishlist", Icon: Heart },
  ];
  const cls = (active: boolean) =>
    `relative flex min-h-11 flex-col items-center justify-center gap-0.5 py-2 text-[11px] focus-visible:outline-2 focus-visible:outline-ring ${
      active ? "font-bold text-brand" : "font-medium text-muted-foreground"}`;
  const bagActive = drawerOpen || pathname === "/cart" || pathname === "/checkout";
  return (
    <nav className="fixed inset-x-0 bottom-0 z-(--z-sticky) border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:hidden print:hidden" aria-label="Main">
      <div className="grid grid-cols-6">
        {items.map(({ href, label, Icon }) => (
          <Link key={label} href={href} aria-current={isActive(href) ? "page" : undefined} className={cls(isActive(href))}>
            <Icon size={20} aria-hidden />{label}
            {isActive(href) ? <span aria-hidden className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-accent" /> : null}
          </Link>
        ))}
        <button aria-label={`Bag, ${count} items`} aria-current={bagActive ? "page" : undefined}
          onClick={() => setDrawerOpen(true)} className={cls(bagActive)}>
          <span className="relative">
            <ShoppingBag size={20} aria-hidden />
            {count > 0 ? <span className="absolute -right-2.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-0.5 text-[10px] font-bold text-accent-foreground">{count}</span> : null}
          </span>
          Bag
          {bagActive ? <span aria-hidden className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-accent" /> : null}
        </button>
        <Link href="/account" aria-current={isActive("/account") ? "page" : undefined} className={cls(isActive("/account"))}>
          <User size={20} aria-hidden />Account
          {isActive("/account") ? <span aria-hidden className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-accent" /> : null}
        </Link>
      </div>
    </nav>
  );
}
