import type { ShippingConfig } from "@/commerce/shipping";
import { normalizePhone } from "@/lib/phone";
import { DEFAULT_SITE_CONTENT } from "@/features/content/site-content";

/** Pure PDP/bag/checkout UX helpers (unit-tested). Delivery figures always
 *  derive from store shipping settings — never hardcode a charge in UI.
 *  ETA/COD wording is merchant copy (Admin → Content → Site copy); callers
 *  pass config.content lines, defaults keep the seeded wording. */
export const DELIVERY_ETA = DEFAULT_SITE_CONTENT.deliveryEta;

type Money = (poisha: number) => string;

/** Early delivery-charge lines for PDP / bag / cart / checkout decision zones. */
export function deliverySummaryLines(
  shipping: ShippingConfig | undefined,
  opts: {
    codEnabled?: boolean; format: Money;
    /** Merchant copy overrides; empty string hides that line. */
    content?: { deliveryEta?: string; codLine?: string };
  },
): string[] {
  const lines: string[] = [];
  if (shipping) {
    if (shipping.mode === "options" && shipping.options.length > 0) {
      if (shipping.options.length <= 3) {
        lines.push(
          shipping.options
            .map((o) => `${o.label} ${o.charge === 0 ? "free" : opts.format(o.charge)}`)
            .join(" · "),
        );
      } else {
        const charges = shipping.options.map((o) => o.charge);
        const min = Math.min(...charges);
        const max = Math.max(...charges);
        lines.push(
          min === max
            ? `Delivery ${min === 0 ? "free" : opts.format(min)}`
            : `Delivery ${opts.format(min)}–${opts.format(max)} depending on area`,
        );
      }
    } else {
      const dhaka = Object.entries(shipping.districtCharges).find(
        ([k]) => k.trim().toLowerCase() === "dhaka",
      )?.[1];
      if (dhaka !== undefined && dhaka !== shipping.defaultCharge) {
        lines.push(
          `Delivery ${opts.format(dhaka)} inside Dhaka · ${opts.format(shipping.defaultCharge)} outside Dhaka`,
        );
      } else {
        lines.push(
          `Delivery ${shipping.defaultCharge === 0 ? "free" : opts.format(shipping.defaultCharge)} all over Bangladesh`,
        );
      }
    }
    if (shipping.freeDeliveryMin > 0)
      lines.push(`Free delivery on orders over ${opts.format(shipping.freeDeliveryMin)}`);
  }
  const eta = opts.content?.deliveryEta ?? DELIVERY_ETA;
  if (eta.trim()) lines.push(eta);
  const cod = opts.content?.codLine ?? DEFAULT_SITE_CONTENT.codLine;
  if (opts.codEnabled && cod.trim()) lines.push(cod);
  return lines;
}

/** wa.me help link with context prefill; null when no usable store phone. */
export function whatsappHelpUrl(storePhone: string | undefined, context: string): string | null {
  const digits = (storePhone ?? "").replace(/\D/g, "");
  if (digits.length < 10) return null;
  const intl = normalizePhone(storePhone!).replace("+", "");
  return `https://wa.me/${intl}?text=${encodeURIComponent(context)}`;
}

/** Manual-payment option label derived from configured gateways. */
export function manualPaymentLabel(gateways: { name: string }[]): string {
  const names = [...new Set(gateways.map((g) => g.name.trim()).filter(Boolean))];
  if (names.length === 0) return "Mobile banking";
  if (names.length <= 2) return `Mobile banking (${names.join(" / ")})`;
  return `Mobile banking (${names.slice(0, 2).join(" / ")} +${names.length - 2} more)`;
}

/* ---- Checkout draft / prefill -------------------------------------------
 * Only contact/address fields persist locally. Payment fields (transaction
 * id, sender number), coupon and payment choice are NEVER stored. */
export interface CheckoutDraft {
  name: string;
  phone: string;
  district: string;
  thana: string;
  address: string;
  optionId: string;
}
export const EMPTY_DRAFT: CheckoutDraft = {
  name: "",
  phone: "",
  district: "",
  thana: "",
  address: "",
  optionId: "",
};
export const CHECKOUT_DRAFT_KEY = "checkout-draft:v1";
export const CHECKOUT_LAST_USED_KEY = "checkout-last-used:v1";

const DRAFT_FIELDS = ["name", "phone", "district", "thana", "address", "optionId"] as const;
const MAX_LEN: Record<(typeof DRAFT_FIELDS)[number], number> = {
  name: 120,
  phone: 24,
  district: 80,
  thana: 80,
  address: 400,
  optionId: 128,
};

/** Allowlist-serialize: extra/sensitive keys in the input never leak out. */
export function serializeDraft(draft: Partial<CheckoutDraft> & Record<string, unknown>): string {
  const out: Record<string, string> = {};
  for (const f of DRAFT_FIELDS) {
    const v = draft[f];
    if (typeof v === "string" && v.trim()) out[f] = v.slice(0, MAX_LEN[f]);
  }
  return JSON.stringify(out);
}

export function parseDraft(raw: string | null | undefined): CheckoutDraft {
  const out = { ...EMPTY_DRAFT };
  if (!raw) return out;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return out;
    for (const f of DRAFT_FIELDS) {
      const v = parsed[f];
      if (typeof v === "string") out[f] = v.slice(0, MAX_LEN[f]);
    }
  } catch {
    /* corrupt draft -> empty, never crash checkout */
  }
  return out;
}

/** Signed-in default-address/profile values win per field; the guest draft
 *  (or last-used details) fills only what the account does not provide. */
export function mergePrefill(
  server: Partial<CheckoutDraft> | undefined,
  local: CheckoutDraft,
): CheckoutDraft {
  const out = { ...EMPTY_DRAFT };
  for (const f of DRAFT_FIELDS) {
    const s = server?.[f]?.trim();
    out[f] = s ? server![f]! : local[f];
  }
  return out;
}

/* ---- PDP variant choice ---------------------------------------------------
 * No size preselect when there is a real choice (wrong-size COD orders).
 * Single-size / no-size products still resolve immediately. Colour keeps
 * the first in-stock colour so only the size decision is forced. */
export interface VariantChoiceLike {
  size: string | null;
  colour: string | null;
  stockStatus: string;
}
export function initialVariantChoice<T extends VariantChoiceLike>(
  variants: T[],
): { size: string | null; colour: string | null; sizeRequired: boolean } {
  const sizes = [...new Set(variants.map((v) => v.size).filter(Boolean))] as string[];
  const colours = [...new Set(variants.map((v) => v.colour).filter(Boolean))] as string[];
  const firstInStock = variants.find((v) => v.stockStatus === "in_stock") ?? variants[0];
  return {
    size: sizes.length === 1 ? sizes[0]! : null,
    colour: colours.length > 0 ? (firstInStock?.colour ?? colours[0]!) : null,
    sizeRequired: sizes.length > 1,
  };
}

/** Price span across buyable variants (all variants when none buyable). */
export function priceRange<T extends VariantChoiceLike & { price: number }>(
  variants: T[],
): { min: number; max: number } | null {
  if (!variants.length) return null;
  const buyable = variants.filter((v) => v.stockStatus === "in_stock");
  const pool = buyable.length ? buyable : variants;
  const prices = pool.map((v) => v.price);
  return { min: Math.min(...prices), max: Math.max(...prices) };
}

/** District-aware confirmation ETA (honest "usually", never a promise). */
export function orderEtaText(
  status: string,
  district: string | null | undefined,
  createdAtIso: string,
): string | null {
  if (["delivered", "completed", "cancelled", "returned", "refunded"].includes(status)) return null;
  if (status === "shipped")
    return "Your parcel is with the courier — usually delivered within 1–2 days.";
  const insideDhaka = district?.trim().toLowerCase() === "dhaka";
  const [fromDays, toDays] = insideDhaka ? [1, 2] : [2, 4];
  const created = new Date(createdAtIso);
  if (Number.isNaN(created.getTime()))
    return `Usually delivered within ${fromDays}–${toDays} working days after confirmation.`;
  const fmt = (d: Date) =>
    d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Dhaka" });
  const from = new Date(created.getTime() + fromDays * 86400000);
  const to = new Date(created.getTime() + toDays * 86400000);
  return `Estimated delivery ${fmt(from)} – ${fmt(to)} (${insideDhaka ? "inside Dhaka, usually 1–2" : "outside Dhaka, usually 2–4"} working days after confirmation).`;
}
