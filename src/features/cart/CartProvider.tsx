"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { addItem, cartSubtotal, setQty, type CartItem } from "@/commerce/cart";

interface CartCtx {
  items: CartItem[]; count: number; subtotal: number; drawerOpen: boolean;
  add: (item: CartItem, fromEl?: HTMLElement | null) => void;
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
export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  useEffect(() => { const t = requestAnimationFrame(() => { setItems(load("cart", [])); setWishlist(load("wishlist", [])); }); return () => cancelAnimationFrame(t); }, []);
  useEffect(() => { localStorage.setItem("cart", JSON.stringify(items)); }, [items]);
  useEffect(() => { localStorage.setItem("wishlist", JSON.stringify(wishlist)); }, [wishlist]);
  const add = useCallback((item: CartItem, fromEl?: HTMLElement | null) => {
    setItems((prev) => addItem(prev, item));
    flyToBag(fromEl);
    setTimeout(() => setDrawerOpen(true), 650);
  }, []);
  const value = useMemo<CartCtx>(() => ({
    items, count: items.reduce((n, i) => n + i.qty, 0), subtotal: cartSubtotal(items), drawerOpen,
    add,
    updateQty: (v, q) => setItems((prev) => setQty(prev, v, q)),
    remove: (v) => setItems((prev) => prev.filter((i) => i.variantId !== v)),
    clear: () => setItems([]),
    setDrawerOpen,
    wishlist,
    toggleWishlist: (pid) => setWishlist((prev) => (prev.includes(pid) ? prev.filter((x) => x !== pid) : [...prev, pid])),
  }), [items, drawerOpen, add, wishlist]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
