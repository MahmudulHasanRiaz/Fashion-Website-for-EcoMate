import type { CartItem } from "@/commerce/cart";

/**
 * Cart persistence rules (pure, unit-tested in tests/cart-persistence.test.ts).
 *
 * Storage model:
 * - Guest cart: localStorage `cart:v1` (legacy unversioned `cart` migrated).
 * - Signed-in cart: localStorage `cart:user:<id>`; on sign-in the guest cart
 *   is merged into it and the guest key cleared, so nothing is lost and a
 *   later sign-out does not leak the account bag to the next guest.
 * - Badge count mirror: `cart_count` cookie, read server-side by the
 *   storefront layout so the bag badge is correct in the first HTML paint
 *   after a reload (no 0-flash, no hydration mismatch).
 */
export const CART_KEY = "cart:v1";
export const LEGACY_CART_KEY = "cart";
export const WISHLIST_KEY = "wishlist:v1";
export const LEGACY_WISHLIST_KEY = "wishlist";
export const CART_COUNT_COOKIE = "cart_count";
export const MAX_QTY = 99;

export function accountCartKey(userId: string): string {
  return `cart:user:${userId}`;
}

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const strOrNull = (v: unknown): string | null =>
  typeof v === "string" && v ? v : null;

/** Validate one stored line; returns null for anything unusable. */
function parseItem(raw: unknown): CartItem | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const variantId = str(r.variantId);
  const productId = str(r.productId);
  const price = typeof r.price === "number" ? Math.round(r.price) : NaN;
  const qty = typeof r.qty === "number" ? Math.floor(r.qty) : NaN;
  if (!variantId || !productId || !Number.isFinite(price) || price < 0) return null;
  if (!Number.isFinite(qty) || qty <= 0) return null;
  return {
    variantId,
    productId,
    slug: str(r.slug),
    name: str(r.name),
    sku: str(r.sku),
    size: strOrNull(r.size),
    colour: strOrNull(r.colour),
    price: price as CartItem["price"],
    image: str(r.image),
    qty: Math.min(MAX_QTY, qty),
  };
}

/**
 * Parse a stored cart payload. Tolerates corrupt JSON, non-arrays and
 * malformed lines; duplicate variant lines are merged (qty summed, capped).
 */
export function parseCart(raw: string | null | undefined): CartItem[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const byVariant = new Map<string, CartItem>();
  for (const entry of data) {
    const item = parseItem(entry);
    if (!item) continue;
    const existing = byVariant.get(item.variantId);
    if (existing) existing.qty = Math.min(MAX_QTY, existing.qty + item.qty);
    else byVariant.set(item.variantId, item);
  }
  return [...byVariant.values()];
}

export function serializeCart(items: CartItem[]): string {
  return JSON.stringify(items);
}

export function parseWishlist(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return [...new Set(data.filter((x): x is string => typeof x === "string" && x.length > 0))];
  } catch {
    return [];
  }
}

/**
 * Merge a guest cart into the account cart on sign-in. Same variant lines
 * sum quantities (capped); account line metadata/price wins (it is the
 * fresher record), guest-only lines are appended in guest order.
 */
export function mergeCarts(guest: CartItem[], account: CartItem[]): CartItem[] {
  const merged = account.map((i) => ({ ...i }));
  const byVariant = new Map(merged.map((i) => [i.variantId, i]));
  for (const item of guest) {
    const existing = byVariant.get(item.variantId);
    if (existing) existing.qty = Math.min(MAX_QTY, existing.qty + item.qty);
    else {
      const copy = { ...item };
      merged.push(copy);
      byVariant.set(copy.variantId, copy);
    }
  }
  return merged;
}

export function cartCount(items: CartItem[]): number {
  return items.reduce((n, i) => n + i.qty, 0);
}

/** Cookie value written alongside every cart persist (badge SSR mirror). */
export function cartCountCookieValue(items: CartItem[]): string {
  return String(cartCount(items));
}

/** Parse the badge cookie server-side; anything odd reads as 0. */
export function parseCartCountCookie(value: string | null | undefined): number {
  if (!value) return 0;
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? Math.min(n, 9999) : 0;
}
