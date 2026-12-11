/** Pure helpers for admin list pages: pagination + form validation. */

export const ADMIN_PER_PAGE = 20;

export function parsePage(raw: string | undefined): number {
  const n = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

export function pageCount(total: number, perPage = ADMIN_PER_PAGE): number {
  return Math.max(1, Math.ceil(total / perPage));
}

/** Clamp a requested page into range so stale ?page=999 shows the last page. */
export function clampPage(page: number, total: number, perPage = ADMIN_PER_PAGE): number {
  return Math.min(Math.max(1, page), pageCount(total, perPage));
}

export function pageRange(page: number, total: number, perPage = ADMIN_PER_PAGE): { from: number; to: number } {
  if (total === 0) return { from: 0, to: 0 };
  const from = (page - 1) * perPage + 1;
  return { from, to: Math.min(total, from + perPage - 1) };
}

/** Coupon rules shared by the form (min/max attrs) and the server action. */
export function validateCoupon(input: {
  code: string; type: string; value: number; minSubtotal: number;
  maxDiscount: number | null; usageLimit: number | null;
}): string | null {
  if (!input.code.trim()) return "Coupon code is required.";
  if (input.type !== "percent" && input.type !== "fixed") return "Coupon type must be percent or fixed.";
  if (!Number.isFinite(input.value) || input.value <= 0) return "Coupon value must be above 0.";
  if (input.type === "percent" && input.value > 100) return "Percent coupon cannot be more than 100%.";
  if (input.minSubtotal < 0) return "Minimum subtotal cannot be negative.";
  if (input.maxDiscount !== null && input.maxDiscount < 0) return "Maximum discount cannot be negative.";
  if (input.usageLimit !== null && input.usageLimit < 1) return "Usage limit must be at least 1, or left empty.";
  return null;
}

/**
 * District charges from the structured editor: parallel districtName /
 * districtCharge form arrays (charge in taka). Blank rows are dropped,
 * duplicate districts keep the last value, negative charges are ignored.
 * Falls back to the legacy "District=charge" textarea format.
 */
export function parseDistrictCharges(
  names: string[], charges: string[], legacyText = "",
): Record<string, number> {
  const out: Record<string, number> = {};
  names.forEach((name, i) => {
    const district = name.trim();
    const charge = Number(charges[i]);
    if (district && Number.isFinite(charge) && charge >= 0) {
      out[district] = Math.round(charge * 100);
    }
  });
  if (Object.keys(out).length === 0 && legacyText.trim()) {
    for (const line of legacyText.split("\n")) {
      const [d, c] = line.split("=").map((x) => x?.trim());
      const charge = Number(c);
      if (d && c && Number.isFinite(charge) && charge >= 0) out[d] = Math.round(charge * 100);
    }
  }
  return out;
}

export interface OnboardingStep {
  id: string; label: string; hint: string; href: string; done: boolean;
}

/** New-store setup checklist shown on the dashboard until complete. */
export function onboardingSteps(state: {
  hasProduct: boolean; deliveryConfigured: boolean; paymentConfigured: boolean;
  ecomateConnected: boolean; legalPagesReady: boolean;
}): OnboardingStep[] {
  return [
    { id: "product", label: "Add your first product", hint: "Or add demo data to preview the store.", href: "/admin/products/new", done: state.hasProduct },
    { id: "delivery", label: "Set delivery charges", hint: "District charges or delivery zones.", href: "/admin/settings?tab=delivery", done: state.deliveryConfigured },
    { id: "payment", label: "Set up payment", hint: "Cash on delivery or a manual gateway (bKash/Nagad).", href: "/admin/settings?tab=payment", done: state.paymentConfigured },
    { id: "ecomate", label: "Connect EcoMate (optional)", hint: "Sync catalogue, orders and tracking.", href: "/admin/connection", done: state.ecomateConnected },
    { id: "legal", label: "Review legal pages", hint: "Privacy, terms, shipping, returns and payment pages.", href: "/admin/content", done: state.legalPagesReady },
  ];
}

/* ---------- Role-aware admin navigation (chunk 4) ---------- */

export type AdminRole = "owner" | "manager" | "staff";

const ROLE_RANK: Record<AdminRole, number> = { owner: 0, manager: 1, staff: 2 };

/** Unknown/missing roles get staff access only (least privilege). */
export function canAccessAdminSection(role: string | null | undefined, minRole: AdminRole): boolean {
  const rank = ROLE_RANK[role as AdminRole] ?? ROLE_RANK.staff;
  return rank <= ROLE_RANK[minRole];
}

export interface AdminSection { href: string; label: string; minRole: AdminRole }

/**
 * Single source of truth for nav visibility. Mirrors the page/action guards:
 * staff = dashboard, orders, product list, review moderation (Marketing);
 * manager adds catalogue/content/customers/media/reports; owner adds
 * users, audit, EcoMate connection and settings.
 */
export const ADMIN_SECTIONS: AdminSection[] = [
  { href: "/admin", label: "Dashboard", minRole: "staff" },
  { href: "/admin/orders", label: "Orders", minRole: "staff" },
  { href: "/admin/products", label: "Products", minRole: "staff" },
  { href: "/admin/customers", label: "Customers", minRole: "manager" },
  { href: "/admin/taxonomy", label: "Categories", minRole: "manager" },
  { href: "/admin/content", label: "Content", minRole: "manager" },
  { href: "/admin/media", label: "Media", minRole: "manager" },
  { href: "/admin/marketing", label: "Marketing", minRole: "staff" },
  { href: "/admin/users", label: "Users", minRole: "owner" },
  { href: "/admin/audit", label: "Audit log", minRole: "owner" },
  { href: "/admin/reports", label: "Reports", minRole: "manager" },
  { href: "/admin/connection", label: "EcoMate", minRole: "owner" },
  { href: "/admin/settings", label: "Settings", minRole: "owner" },
];

export function adminSectionsForRole(role: string | null | undefined): AdminSection[] {
  return ADMIN_SECTIONS.filter((s) => canAccessAdminSection(role, s.minRole));
}

/** Minimum role for an admin path, including stricter sub-pages. */
export function requiredRoleForAdminPath(pathname: string): AdminRole | null {
  if (/^\/admin\/products\/(new|[^/]+)\/?$/.test(pathname)) return "manager";
  if (/^\/admin\/orders\/[^/]+\/invoice\/?$/.test(pathname)) return "manager";
  const section = [...ADMIN_SECTIONS]
    .sort((a, b) => b.href.length - a.href.length)
    .find((s) => pathname === s.href || pathname.startsWith(`${s.href}/`));
  return section?.minRole ?? null;
}

/* ---------- Content-block link field ---------- */

/** Common destinations offered by the link picker; custom paths stay editable. */
export const CONTENT_LINK_DESTINATIONS = [
  { label: "Home", value: "/" },
  { label: "Shop all products", value: "/shop" },
  { label: "Search", value: "/search" },
  { label: "Wishlist", value: "/wishlist" },
  { label: "Cart", value: "/cart" },
  { label: "Contact", value: "/contact" },
] as const;

export type ContentLinkResult = { value: string | null; error: string | null };

/**
 * Normalise a merchant-typed content link. Relative paths are first-class
 * ("/shop", and bare "shop" becomes "/shop"); bare domains gain https://.
 * Anything else (javascript:, data:, protocol-relative, spaces) is an
 * explicit error instead of being silently dropped.
 */
export function normalizeContentLink(raw: string | null | undefined): ContentLinkResult {
  const s = (raw ?? "").trim().slice(0, 512);
  if (!s) return { value: null, error: null };
  const invalid = { value: null, error: "Link must be a store path like /shop or a full https:// address." };
  if (/[\s\\]/.test(s) || s.startsWith("//")) return invalid;
  if (s.startsWith("/")) return { value: s, error: null };
  if (/^https:\/\//i.test(s)) {
    try { new URL(s); return { value: s, error: null }; } catch { return invalid; }
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return invalid; // javascript:, data:, http:, …
  // Bare domain (has a dot before any slash) vs bare store path.
  const head = s.split(/[/?#]/)[0]!;
  if (head.includes(".")) {
    const url = `https://${s}`;
    try { new URL(url); return { value: url, error: null }; } catch { return invalid; }
  }
  return { value: `/${s}`, error: null };
}

/* ---------- Scale helpers: search + paging + load-more ---------- */

/** Case-insensitive substring match across the given fields. */
export function matchesQuery(q: string, fields: (string | null | undefined)[]): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return fields.some((f) => (f ?? "").toLowerCase().includes(needle));
}

export function filterRows<T>(rows: T[], q: string, fields: (row: T) => (string | null | undefined)[]): T[] {
  return q.trim() ? rows.filter((r) => matchesQuery(q, fields(r))) : rows;
}

/** Clamped in-memory page slice for lists already loaded in full. */
export function paginateSlice<T>(rows: T[], page: number, perPage = ADMIN_PER_PAGE): { rows: T[]; page: number; total: number } {
  const total = rows.length;
  const clamped = clampPage(page, total, perPage);
  return { rows: rows.slice((clamped - 1) * perPage, clamped * perPage), page: clamped, total };
}

/** Progressive reveal window (media picker): never render the whole cap at once. */
export function loadMoreWindow(shown: number, total: number, step = 30): { visible: number; hasMore: boolean; next: number } {
  const visible = Math.min(Math.max(step, shown), total);
  return { visible, hasMore: visible < total, next: Math.min(total, visible + step) };
}
