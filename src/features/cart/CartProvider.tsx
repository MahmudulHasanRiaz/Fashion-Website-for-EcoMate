"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CheckCircle2, X } from "lucide-react";
import { addItem, cartSubtotal, setQty, type CartItem } from "@/commerce/cart";
import { formatMoney } from "@/lib/money";
import { track } from "@/components/storefront/track";
import { authClient } from "@/server/auth/client";
import {
  CART_COUNT_COOKIE, CART_KEY, LEGACY_CART_KEY, LEGACY_WISHLIST_KEY, WISHLIST_KEY,
  accountCartKey, cartCount, cartCountCookieValue, mergeCarts, parseCart, parseWishlist,
  serializeCart,
} from "./cart-storage";

interface CartCtx {
  items: CartItem[]; count: number; subtotal: number; drawerOpen: boolean;
  /** False until the stored cart has been read on the client. Until then
   *  `count` is the server-rendered cookie value and `items` is empty —
   *  surfaces must not flash an "empty bag" state while this is false. */
  hydrated: boolean;
  /** Free-delivery threshold in poisha (0 = disabled), from store settings. */
  freeDeliveryMin: number;
  /** Store currency symbol from settings — never hardcode ৳ in UI. */
  currencySymbol: string;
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
function readStored(key: string, legacyKey: string): string | null {
  try { return localStorage.getItem(key) ?? localStorage.getItem(legacyKey); } catch { return null; }
}
function writeStored(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* private mode / quota: cart stays in memory */ }
}
function removeStored(key: string) {
  try { localStorage.removeItem(key); } catch { /* ignore */ }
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
export function CartProvider({ children, freeDeliveryMin = 0, initialCount = 0, currencySymbol = "\u09F3" }: {
  children: React.ReactNode; freeDeliveryMin?: number;
  /** Bag count from the cart_count cookie, rendered by the server so the
   *  badge is correct on first paint after reload/full navigation. */
  initialCount?: number;
  currencySymbol?: string;
}) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);
  // Which localStorage key the live cart belongs to: guest key, or
  // cart:user:<id> once signed in (see sign-in merge effect below).
  const ownerKeyRef = useRef<string>(CART_KEY);
  const itemsRef = useRef<CartItem[]>([]);
  useEffect(() => { itemsRef.current = items; }, [items]);
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const userId = session?.user?.id ?? null;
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
  // Hydrate once on mount. The persist effects below are gated on
  // `hydrated`: previously they ran on mount with the initial empty state
  // and overwrote the stored cart with [] before this deferred load read
  // it — the bag reset to 0 on every full page load/reload/search submit.
  // Until hydration completes the badge shows the cookie count, so there
  // is no 0-flash either.
  useEffect(() => {
    const t = requestAnimationFrame(() => {
      const stored = parseCart(readStored(CART_KEY, LEGACY_CART_KEY));
      // Anything added before hydration merges in instead of being lost.
      setItems((prev) => (prev.length ? mergeCarts(prev, stored) : stored));
      setWishlist(parseWishlist(readStored(WISHLIST_KEY, LEGACY_WISHLIST_KEY)));
      setHydrated(true);
    });
    return () => cancelAnimationFrame(t);
  }, []);
  useEffect(() => {
    if (!hydrated) return;
    writeStored(ownerKeyRef.current, serializeCart(items));
    // Badge mirror for SSR first paint (layout reads this cookie).
    document.cookie = `${CART_COUNT_COOKIE}=${cartCountCookieValue(items)}; path=/; max-age=${60 * 60 * 24 * 30}; samesite=lax`;
  }, [items, hydrated]);
  useEffect(() => {
    if (!hydrated) return;
    writeStored(WISHLIST_KEY, JSON.stringify(wishlist));
  }, [wishlist, hydrated]);
  // Guest -> account merge on sign-in; account -> guest restore on sign-out.
  // Runs once per identity change; while the session is still resolving we
  // keep the guest cart untouched so nothing is merged into the wrong owner.
  useEffect(() => {
    if (!hydrated || sessionPending) return;
    const targetKey = userId ? accountCartKey(userId) : CART_KEY;
    if (ownerKeyRef.current === targetKey) return;
    if (userId) {
      const accountItems = parseCart(readStored(targetKey, targetKey));
      const merged = mergeCarts(itemsRef.current, accountItems);
      ownerKeyRef.current = targetKey;
      setItems(merged);
      // Guest lines now live in the account cart; clear the guest copy so
      // they are not merged again (double-counted) on the next sign-in.
      removeStored(CART_KEY);
      removeStored(LEGACY_CART_KEY);
    } else {
      ownerKeyRef.current = CART_KEY;
      setItems(parseCart(readStored(CART_KEY, LEGACY_CART_KEY)));
    }
  }, [hydrated, sessionPending, userId]);
  // Keep tabs in sync: another tab's cart write replaces ours (guarded
  // against echoing our own identical value back and forth).
  useEffect(() => {
    if (!hydrated) return;
    const onStorage = (e: StorageEvent) => {
      if (e.key !== ownerKeyRef.current) return;
      const incoming = parseCart(e.newValue);
      if (serializeCart(incoming) !== serializeCart(itemsRef.current)) setItems(incoming);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [hydrated]);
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
    items, count: hydrated ? cartCount(items) : initialCount,
    subtotal: cartSubtotal(items), drawerOpen, freeDeliveryMin, currencySymbol, hydrated,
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
  }), [items, drawerOpen, add, wishlist, freeDeliveryMin, currencySymbol, setDrawerOpen, hydrated, initialCount]);
  return (
    <Ctx.Provider value={value}>
      {children}
      {/* Confirmation sits above the generic toast zone and bottom nav, so
          it never overlaps either toast or the bag badge. */}
      {justAdded && !drawerOpen ? (
        <div role="status" className="animate-toast fixed inset-x-4 bottom-[calc(var(--bottom-nav-h)+5.75rem)] z-(--z-toast) mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-border bg-background p-3 shadow-lg md:bottom-24">
          {justAdded.image
            ? <img src={justAdded.image} alt="" className="product-image w-10 shrink-0 rounded-md object-cover" />
            : <CheckCircle2 size={22} className="shrink-0 text-success" aria-hidden />}
          <p className="min-w-0 flex-1 text-sm">
            <span className="block truncate font-semibold">Added to bag</span>
            <span className="block truncate text-muted-foreground">{justAdded.name} · {formatMoney(justAdded.price * justAdded.qty, currencySymbol)}</span>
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
