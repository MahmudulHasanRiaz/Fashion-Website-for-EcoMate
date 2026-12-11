"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Heart, Menu, Search, ShoppingBag, User, X } from "lucide-react";
import { useCart } from "@/features/cart/CartProvider";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { iconButtonCls } from "@/components/ui/classes";

export interface HeaderCategory { slug: string; name: string; parentSlug: string | null; count: number }

export function Header({ storeName, categories }: { storeName: string; categories: HeaderCategory[] }) {
  const { count, setDrawerOpen } = useCart();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const query = useSyncExternalStore(() => () => {}, () => window.location.search, () => "");
  const params = new URLSearchParams(query);
  const activeCategory = pathname === "/shop" ? params.get("category") : null;
  const saleActive = pathname === "/shop" && params.get("sale") === "1";
  const roots = categories.filter((c) => !c.parentSlug);
  const childrenOf = (slug: string) => categories.filter((c) => c.parentSlug === slug);

  const [lastPath, setLastPath] = useState(pathname + query);
  if (lastPath !== pathname + query) { setLastPath(pathname + query); setMenuOpen(false); }
  useEffect(() => {
    if (!menuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    menuRef.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; document.removeEventListener("keydown", onKey); };
  }, [menuOpen]);

  const navCls = (active: boolean) =>
    `flex min-h-11 shrink-0 items-center rounded-full px-3 hover:underline focus-visible:outline-2 focus-visible:outline-ring ${active ? "bg-surface font-bold" : ""}`;
  const iconCls = (active: boolean) => `${iconButtonCls} ${active ? "bg-surface" : ""}`;
  const labelCls = "hidden text-xs font-medium xl:block";
  const searchInputCls = "min-h-11 w-full rounded-full border border-border-strong bg-background py-2 pl-9 pr-4 text-base placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/40";

  return (
    <header className="sticky top-0 z-(--z-sticky) pt-[env(safe-area-inset-top)] border-b border-border bg-background/90 backdrop-blur print:hidden">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-1 px-3 sm:gap-2 sm:px-4">
        <button aria-label="Open menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}
          className={`${iconButtonCls} lg:hidden`} title="Menu"><Menu size={20} /></button>
        <Link href="/" title={storeName}
          className="min-w-0 max-w-[42vw] truncate text-lg font-bold tracking-tight focus-visible:outline-2 focus-visible:outline-ring sm:max-w-56 lg:max-w-64">
          {storeName}
        </Link>
        <nav className="ml-2 hidden min-w-0 gap-0.5 overflow-x-auto text-sm font-medium lg:flex" aria-label="Categories">
          {roots.slice(0, 6).map((c) => (
            <Link key={c.slug} href={`/shop?category=${c.slug}`} aria-current={activeCategory === c.slug ? "page" : undefined}
              className={navCls(activeCategory === c.slug)}>{c.name}</Link>
          ))}
          <Link href="/shop" aria-current={pathname === "/shop" && !activeCategory && !saleActive ? "page" : undefined}
            className={navCls(pathname === "/shop" && !activeCategory && !saleActive)}>Shop all</Link>
          <Link href="/shop?sale=1" aria-current={saleActive ? "page" : undefined}
            className={`${navCls(saleActive)} font-semibold text-accent`}>Sale</Link>
        </nav>
        <form method="get" action="/search" role="search" className="ml-auto hidden min-w-0 max-w-sm flex-1 md:block lg:ml-4">
          <label htmlFor="header-search" className="sr-only">Search products</label>
          <div className="relative">
            <Search size={17} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input id="header-search" name="q" type="search" autoComplete="off" placeholder="Search products, brands, SKU" className={searchInputCls} />
          </div>
        </form>
        <div className="ml-auto flex items-center md:ml-0">
          <Link href="/wishlist" aria-label="Wishlist" title="Wishlist" aria-current={pathname === "/wishlist" ? "page" : undefined}
            className={`${iconCls(pathname === "/wishlist")} hidden !w-auto grid-flow-col gap-1.5 px-2.5 md:grid`}>
            <Heart size={20} /><span className={labelCls}>Wishlist</span>
          </Link>
          <Link href="/account" aria-label="Account" title="Account" aria-current={pathname === "/account" ? "page" : undefined}
            className={`${iconCls(pathname === "/account")} hidden !w-auto grid-flow-col gap-1.5 px-2.5 md:grid`}>
            <User size={20} /><span className={labelCls}>Account</span>
          </Link>
          <button data-cart-bag aria-label={`Bag, ${count} items`} title="Bag" onClick={() => setDrawerOpen(true)}
            className={`relative ${iconCls(pathname === "/cart")} !w-auto grid-flow-col gap-1.5 px-2.5`}>
            <ShoppingBag size={20} /><span className={labelCls}>Bag</span>
            {count > 0 ? <span className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-0.5 text-[10px] font-bold text-accent-foreground">{count}</span> : null}
          </button>
        </div>
      </div>
      <form method="get" action="/search" role="search" className="px-3 pb-2 md:hidden">
        <label htmlFor="header-search-mobile" className="sr-only">Search products</label>
        <div className="relative">
          <Search size={17} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input id="header-search-mobile" name="q" type="search" autoComplete="off"
            placeholder="Search products, brands, SKU" className={searchInputCls} />
        </div>
      </form>

      {menuOpen && (
        <div className="fixed inset-0 z-(--z-drawer) lg:hidden">
          <button aria-label="Close menu" tabIndex={-1} className="animate-fade absolute inset-0 bg-black/55" onClick={() => setMenuOpen(false)} />
          <div ref={menuRef} role="dialog" aria-modal="true" aria-label="Menu"
            className="animate-fade absolute inset-y-0 left-0 flex w-[min(86vw,22rem)] max-w-full flex-col overflow-x-hidden overflow-y-auto bg-background shadow-lg">
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
              <p className="min-w-0 flex-1 truncate font-bold">{storeName}</p>
              <button data-autofocus aria-label="Close menu" onClick={() => setMenuOpen(false)} className={`${iconButtonCls} shrink-0`}><X size={19} /></button>
            </div>
            <form method="get" action="/search" role="search" className="border-b border-border px-4 py-3">
              <label htmlFor="menu-search" className="sr-only">Search products</label>
              <div className="relative">
                <Search size={17} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input id="menu-search" name="q" type="search" autoComplete="off" placeholder="Search products" className={searchInputCls} />
              </div>
            </form>
            <nav aria-label="Categories" className="p-2">
              {roots.length === 0 ? (
                <Link href="/shop" className="flex min-h-11 items-center justify-between rounded-lg px-3 font-semibold hover:bg-surface">
                  Shop all <ChevronRight size={16} aria-hidden />
                </Link>
              ) : roots.map((c) => (
                <div key={c.slug}>
                  <Link href={`/shop?category=${c.slug}`} aria-current={activeCategory === c.slug ? "page" : undefined}
                    className={`flex min-h-11 items-center justify-between rounded-lg px-3 font-semibold hover:bg-surface ${activeCategory === c.slug ? "bg-surface" : ""}`}>
                    {c.name}
                    <span className="text-xs font-normal text-muted-foreground">{c.count}</span>
                  </Link>
                  {childrenOf(c.slug).map((ch) => (
                    <Link key={ch.slug} href={`/shop?category=${ch.slug}`} aria-current={activeCategory === ch.slug ? "page" : undefined}
                      className={`flex min-h-11 items-center justify-between rounded-lg py-1 pl-7 pr-3 text-sm hover:bg-surface ${activeCategory === ch.slug ? "bg-surface font-semibold" : ""}`}>
                      {ch.name}
                      <span className="text-xs text-muted-foreground">{ch.count}</span>
                    </Link>
                  ))}
                </div>
              ))}
              <Link href="/shop?sale=1" className="flex min-h-11 items-center justify-between rounded-lg px-3 font-semibold text-accent hover:bg-surface">
                Sale <ChevronRight size={16} aria-hidden />
              </Link>
            </nav>
            <nav aria-label="Account" className="mt-auto border-t border-border p-2 text-sm font-medium">
              <Link href="/account" className="flex min-h-11 items-center gap-2.5 rounded-lg px-3 hover:bg-surface"><User size={17} aria-hidden /> Account</Link>
              <Link href="/wishlist" className="flex min-h-11 items-center gap-2.5 rounded-lg px-3 hover:bg-surface"><Heart size={17} aria-hidden /> Wishlist</Link>
              <Link href="/orders" className="flex min-h-11 items-center gap-2.5 rounded-lg px-3 hover:bg-surface"><ShoppingBag size={17} aria-hidden /> Track order</Link>
              <Link href="/contact" className="flex min-h-11 items-center gap-2.5 rounded-lg px-3 hover:bg-surface"><ChevronRight size={17} aria-hidden /> Contact us</Link>
              <div className="flex min-h-11 items-center gap-2.5 rounded-lg px-3"><ThemeToggle /><span>Appearance</span></div>
            </nav>
          </div>
        </div>
      )}
    </header>
  );
}
