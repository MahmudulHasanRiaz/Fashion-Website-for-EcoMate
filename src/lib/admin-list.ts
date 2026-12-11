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
