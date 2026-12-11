"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CheckCircle2, X } from "lucide-react";
import { addItem, cartSubtotal, setQty, type CartItem } from "@/commerce/cart";
import { formatMoney } from "@/lib/money";
import { track } from "@/components/storefront/track";

interface CartCtx {
  items: CartItem[]; count: number; subtotal: number; drawerOpen: boolean;
  /** Free-delivery threshold in poisha (0 = disabled), from store settings. */
  freeDeliveryMin: number;
  add: (item: CartItem, fromEl?: HTMLElement | null) => void;
  reprice: (lines: { variantId: string; price: number; available: boolean }[]) => void;
  updateQty: (variantId: string, qty: number) => void;
  remove: (variantId: string) => void; clear: () => void;
  setDrawerOpen: (open: boolean) => void;
  wishlist: string[]; toggleWishlist: (productId: string) => void;
}
const Ctx = createContext<CartCtx | null>(null);
export function useCart(): CartCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useCart outside CartProvider");
  return ctx;
}
function load<T>(key: string, fallback: T): T {
  try { const raw = localStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : fallback; } catch { return fallback; }
}
/** Flying-cart animation: a dot flies from the button to the header bag. */
function flyToBag(fromEl?: HTMLElement | null) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const bag = document.querySelector<HTMLElement>("[data-cart-bag]");
  if (!fromEl || !bag) return;
  const a = fromEl.getBoundingClientRect(); const b = bag.getBoundingClientRect();
  const dot = document.createElement("div");
  dot.style.cssText = `position:fixed;z-index:90;width:18px;height:18px;border-radius:9999px;background:var(--accent);pointer-events:none;left:${a.left + a.width / 2 - 9}px;top:${a.top + a.height / 2 - 9}px;transition:all .65s cubic-bezier(.2,.7,.3,1)`;
  document.body.appendChild(dot);
  requestAnimationFrame(() => {
    dot.style.left = `${b.left + b.width / 2 - 9}px`;
    dot.style.top = `${b.top + b.height / 2 - 9}px`;
    dot.style.transform = "scale(.35)"; dot.style.opacity = "0.4";
  });
  setTimeout(() => dot.remove(), 700);
}
export function CartProvider({ children, freeDeliveryMin = 0 }: { children: React.ReactNode; freeDeliveryMin?: number }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const pathname = usePathname();
  // Drawer/confirmation are scoped to the route they opened on, so they
  // never survive navigation (Start shopping -> /shop etc.).
  const [drawerPath, setDrawerPath] = useState<string | null>(null);
  const drawerOpen = drawerPath !== null && drawerPath === pathname;
  const setDrawerOpen = useCallback((open: boolean) => {
    setDrawerPath(open ? pathname : null);
  }, [pathname]);
  const [justAddedState, setJustAddedState] = useState<{ item: CartItem; path: string } | null>(null);
  const justAdded = justAddedState && justAddedState.path === pathname ? justAddedState.item : null;
  const setJustAdded = useCallback((item: CartItem | null) => {
    setJustAddedState(item ? { item, path: pathname } : null);
  }, [pathname]);
  useEffect(() => { const t = requestAnimationFrame(() => { setItems(load("cart", [])); setWishlist(load("wishlist", [])); }); return () => cancelAnimationFrame(t); }, []);
  useEffect(() => { localStorage.setItem("cart", JSON.stringify(items)); }, [items]);
  useEffect(() => { localStorage.setItem("wishlist", JSON.stringify(wishlist)); }, [wishlist]);
  // No auto-open drawer: a mini confirmation the customer can act on or
  // ignore, so browsing is never interrupted.
  const add = useCallback((item: CartItem, fromEl?: HTMLElement | null) => {
    track("AddToCart", [{ sku: item.sku, name: item.name, pricePoisha: item.price, qty: item.qty }]);
    setItems((prev) => addItem(prev, item));
    flyToBag(fromEl);
    setJustAdded(item);
  }, [setJustAdded]);
  useEffect(() => {
    if (!justAdded) return;
    const t = setTimeout(() => setJustAdded(null), 4500);
    return () => clearTimeout(t);
  }, [justAdded, setJustAdded]);
  const value = useMemo<CartCtx>(() => ({
    items, count: items.reduce((n, i) => n + i.qty, 0), subtotal: cartSubtotal(items), drawerOpen, freeDeliveryMin,
    add,
    updateQty: (v, q) => setItems((prev) => setQty(prev, v, Math.min(99, q))),
    reprice: (lines) => setItems((prev) => prev.flatMap((i) => {
      const line = lines.find((l) => l.variantId === i.variantId);
      if (!line) return [i];
      return line.available ? [{ ...i, price: line.price as CartItem["price"] }] : [];
    })),
    remove: (v) => setItems((prev) => prev.filter((i) => i.variantId !== v)),
    clear: () => setItems([]),
    setDrawerOpen,
    wishlist,
    toggleWishlist: (pid) => setWishlist((prev) => (prev.includes(pid) ? prev.filter((x) => x !== pid) : [...prev, pid])),
  }), [items, drawerOpen, add, wishlist, freeDeliveryMin, setDrawerOpen]);
  return (
    <Ctx.Provider value={value}>
      {children}
      {justAdded && !drawerOpen ? (
        <div role="status" className="animate-toast fixed inset-x-4 bottom-[max(8rem,env(safe-area-inset-bottom))] z-(--z-toast) mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-border bg-background p-3 shadow-lg md:bottom-6">
          {justAdded.image
            ? <img src={justAdded.image} alt="" className="product-image w-10 shrink-0 rounded-md object-cover" />
            : <CheckCircle2 size={22} className="shrink-0 text-success" aria-hidden />}
          <p className="min-w-0 flex-1 text-sm">
            <span className="block truncate font-semibold">Added to bag</span>
            <span className="block truncate text-muted-foreground">{justAdded.name} · {formatMoney(justAdded.price * justAdded.qty)}</span>
          </p>
          <button onClick={() => { setJustAdded(null); setDrawerOpen(true); }}
            className="min-h-11 shrink-0 rounded-full bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-ring">
            View bag
          </button>
          <Link href="/checkout" onClick={() => setJustAdded(null)}
            className="hidden min-h-11 shrink-0 items-center rounded-full px-2 text-sm font-semibold underline sm:flex">
            Checkout
          </Link>
          <button aria-label="Dismiss" onClick={() => setJustAdded(null)}
            className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-full hover:bg-surface">
            <X size={16} />
          </button>
        </div>
      ) : null}
    </Ctx.Provider>
  );
}
