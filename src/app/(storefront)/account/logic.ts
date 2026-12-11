/**
 * Pure account-hub logic (unit-tested in tests/account-hub.test.ts).
 * No React, no fetch — formatting/derivation only.
 */

/** Avatar initials from a display name, falling back to the email local part. */
export function initials(name: string | null | undefined, email?: string | null): string {
  const source = (name ?? "").trim() || (email ?? "").split("@")[0]?.replace(/[._-]+/g, " ").trim() || "";
  const words = source.split(/\s+/).filter(Boolean);
  if (!words.length) return "?";
  const first = [...(words[0] ?? "")][0] ?? "";
  const last = words.length > 1 ? ([...(words[words.length - 1] ?? "")][0] ?? "") : "";
  return (first + last).toUpperCase();
}

export const STAFF_ROLES = ["owner", "manager", "staff"] as const;
export function isStaffRole(role: unknown): boolean {
  return typeof role === "string" && (STAFF_ROLES as readonly string[]).includes(role);
}
export function roleLabel(role: unknown): string | null {
  if (!isStaffRole(role)) return null;
  return (role as string).replace(/^./, (c) => c.toUpperCase());
}

export type StatusTone = "neutral" | "info" | "success" | "warning" | "danger";
/** Order status -> chip tone. Unknown statuses stay neutral, never crash. */
export function statusTone(status: string): StatusTone {
  switch (status) {
    case "delivered":
    case "completed":
      return "success";
    case "confirmed":
    case "processing":
    case "shipped":
      return "info";
    case "pending":
    case "on_hold":
      return "warning";
    case "cancelled":
    case "returned":
    case "refunded":
      return "danger";
    default:
      return "neutral";
  }
}

/** Orders still moving (worth surfacing first / counting as "active"). */
export function isActiveOrder(status: string): boolean {
  return ["pending", "confirmed", "processing", "on_hold", "shipped"].includes(status);
}

export interface ReorderItem {
  variantId: string | null;
  productId: string | null;
  slug: string | null;
  name: string;
  sku: string;
  size: string | null;
  colour: string | null;
  /** Current variant price in poisha (server-resolved), not the old order price. */
  price: number;
  qty: number;
  image: string;
  available: boolean;
}

export interface ReorderPlan {
  /** Variant-safe lines ready for the bag (exact variant, capped qty). */
  addable: ReorderItem[];
  /** Lines that cannot be re-added as-is (gone / unpublished / out of stock). */
  unavailable: ReorderItem[];
}

/**
 * Variant-safe reorder: only lines whose exact variant still exists and is
 * in stock are addable — a size/colour is never guessed or substituted.
 * Duplicate variant lines merge; qty caps at 99 like the bag.
 */
export function planReorder(items: readonly ReorderItem[]): ReorderPlan {
  const byVariant = new Map<string, ReorderItem>();
  const unavailable: ReorderItem[] = [];
  for (const item of items) {
    const qty = Math.max(1, Math.min(99, Math.floor(item.qty) || 1));
    if (!item.available || !item.variantId || !item.productId || !item.slug) {
      unavailable.push({ ...item, qty });
      continue;
    }
    const prev = byVariant.get(item.variantId);
    if (prev) prev.qty = Math.min(99, prev.qty + qty);
    else byVariant.set(item.variantId, { ...item, qty });
  }
  return { addable: [...byVariant.values()], unavailable };
}

export function reorderSummary(plan: ReorderPlan): string {
  const added = plan.addable.reduce((n, i) => n + i.qty, 0);
  const skipped = plan.unavailable.length;
  if (!added && skipped) return "None of these items are available to reorder right now.";
  if (!added) return "This order has no items to reorder.";
  const base = `${added} item${added === 1 ? "" : "s"} added to your bag.`;
  return skipped
    ? `${base} ${skipped} item${skipped === 1 ? " is" : "s are"} no longer available and ${skipped === 1 ? "was" : "were"} skipped.`
    : base;
}

/* ---------------- Preferences (device-local, honest) ---------------- */

export interface AccountPreferences {
  orderUpdates: boolean;
  offers: boolean;
  backInStock: boolean;
}
export const DEFAULT_PREFERENCES: AccountPreferences = {
  orderUpdates: true,
  offers: false,
  backInStock: false,
};
export const PREFERENCES_KEY = "account-preferences:v1";

/** Tolerant parse: junk / partial / wrong types fall back per-field. */
export function parsePreferences(raw: string | null | undefined): AccountPreferences {
  if (!raw) return { ...DEFAULT_PREFERENCES };
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    if (!data || typeof data !== "object") return { ...DEFAULT_PREFERENCES };
    return {
      orderUpdates: typeof data.orderUpdates === "boolean" ? data.orderUpdates : DEFAULT_PREFERENCES.orderUpdates,
      offers: typeof data.offers === "boolean" ? data.offers : DEFAULT_PREFERENCES.offers,
      backInStock: typeof data.backInStock === "boolean" ? data.backInStock : DEFAULT_PREFERENCES.backInStock,
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}
export function serializePreferences(prefs: AccountPreferences): string {
  return JSON.stringify({
    orderUpdates: Boolean(prefs.orderUpdates),
    offers: Boolean(prefs.offers),
    backInStock: Boolean(prefs.backInStock),
  });
}

/* ---------------- Addresses ---------------- */

export interface AddressLike {
  id: string;
  isDefault: boolean;
  updatedAt?: string | null;
}
/** Default first, then most recently updated — stable for equal keys. */
export function sortAddresses<T extends AddressLike>(list: readonly T[]): T[] {
  return [...list].sort((a, b) => {
    if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
    return String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? ""));
  });
}
/** After deleting `removedId`, which remaining address should become default. */
export function nextDefaultId<T extends AddressLike>(list: readonly T[], removedId: string): string | null {
  const remaining = sortAddresses(list.filter((a) => a.id !== removedId));
  if (!remaining.length || remaining.some((a) => a.isDefault)) return null;
  return remaining[0]?.id ?? null;
}

/** Password change validation (mirrors Better Auth min length 8). */
export function passwordChangeError(current: string, next: string, confirm: string): string | null {
  if (!current) return "Enter your current password.";
  if (next.length < 8) return "New password must be at least 8 characters.";
  if (next === current) return "New password must be different from your current password.";
  if (next !== confirm) return "New passwords do not match.";
  return null;
}
