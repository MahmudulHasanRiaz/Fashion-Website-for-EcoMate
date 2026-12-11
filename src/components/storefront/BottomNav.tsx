"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, LayoutGrid, ShoppingBag, Store, User } from "lucide-react";
import { useCart } from "@/features/cart/CartProvider";

/** Slim premium bottom bar: Home / Categories / Shop / Bag / Account.
 *  Wishlist lives in the header + drawer. Each cell is a full-height
 *  ≥44px tap target; the bar is 52px + safe-area (see globals token). */
export function BottomNav() {
  const pathname = usePathname();
  const { count, setDrawerOpen, drawerOpen } = useCart();
  // Hide while scrolling down, ALWAYS return on scroll up, at the top,
  // at the page bottom, and on route change (live bug: it never came back).
  const [hidden, setHidden] = useState(false);
  const lastY = useRef(0);
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) { setLastPath(pathname); setHidden(false); }
  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const y = window.scrollY;
        const delta = y - lastY.current;
        const nearBottom = y + window.innerHeight >= document.documentElement.scrollHeight - 24;
        if (y < 80 || nearBottom || delta < -4) setHidden(false);
        else if (delta > 8 && y > 160) setHidden(true);
        lastY.current = y;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
  const items = [
    { href: "/", label: "Home", Icon: Home },
    { href: "/categories", label: "Categories", Icon: LayoutGrid },
    { href: "/shop", label: "Shop", Icon: Store },
  ];
  const cls = (active: boolean) =>
    `relative flex h-(--bottom-nav-cell) flex-col items-center justify-center gap-0.5 rounded-md text-[11px] leading-none transition-colors duration-(--motion-fast) focus-visible:outline-2 focus-visible:outline-ring ${
      active ? "font-bold text-brand" : "font-medium text-muted-foreground"}`;
  const indicator = (active: boolean) =>
    active ? <span aria-hidden className="absolute inset-x-6 top-0 h-0.5 rounded-full bg-accent" /> : null;
  const bagActive = drawerOpen || pathname === "/cart" || pathname === "/checkout";
  return (
    <nav aria-hidden={hidden && !drawerOpen}
      className={`fixed inset-x-0 bottom-0 z-(--z-bottomnav) border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur transition-transform duration-(--motion-base) md:hidden print:hidden ${
        hidden && !drawerOpen ? "pointer-events-none translate-y-full" : "translate-y-0"}`} aria-label="Main">
      <div className="grid grid-cols-5 px-1">
        {items.map(({ href, label, Icon }) => (
          <Link key={label} href={href} aria-current={isActive(href) ? "page" : undefined} className={cls(isActive(href))}>
            <Icon size={20} aria-hidden />{label}{indicator(isActive(href))}
          </Link>
        ))}
        <button type="button" aria-label={`Bag, ${count} items`} aria-current={bagActive ? "page" : undefined}
          onClick={() => setDrawerOpen(true)} className={cls(bagActive)}>
          <span className="relative">
            <ShoppingBag size={20} aria-hidden />
            {count > 0 ? (
              <span className="absolute -right-2.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-0.5 text-[10px] font-bold tabular-nums text-accent-foreground">
                {count > 99 ? "99+" : count}
              </span>
            ) : null}
          </span>
          Bag{indicator(bagActive)}
        </button>
        <Link href="/account" aria-current={isActive("/account") ? "page" : undefined} className={cls(isActive("/account"))}>
          <User size={20} aria-hidden />Account{indicator(isActive("/account"))}
        </Link>
      </div>
    </nav>
  );
}
