import type { Poisha } from "@/lib/money";
export interface CartItem {
  variantId: string; productId: string; slug: string; name: string; sku: string;
  size: string | null; colour: string | null; price: Poisha; image: string; qty: number;
}
export function cartSubtotal(items: CartItem[]): Poisha {
  return items.reduce((sum, i) => sum + i.price * i.qty, 0);
}
export function addItem(items: CartItem[], item: CartItem): CartItem[] {
  const found = items.find((i) => i.variantId === item.variantId);
  if (!found) return [...items, item];
  return items.map((i) => (i.variantId === item.variantId ? { ...i, qty: i.qty + item.qty } : i));
}
export function setQty(items: CartItem[], variantId: string, qty: number): CartItem[] {
  if (qty <= 0) return items.filter((i) => i.variantId !== variantId);
  return items.map((i) => (i.variantId === variantId ? { ...i, qty } : i));
}
