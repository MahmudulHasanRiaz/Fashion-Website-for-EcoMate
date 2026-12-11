/** Admin-configurable checkout field order (Settings → Delivery).
 *  Validation is unchanged — this only controls display order. */
export const CHECKOUT_FIELDS = ["phone", "name", "district", "thana", "address"] as const;
export type CheckoutFieldKey = (typeof CHECKOUT_FIELDS)[number];
export const CHECKOUT_FIELD_LABELS: Record<CheckoutFieldKey, string> = {
  phone: "Mobile", name: "Name", district: "District", thana: "Thana / Upazila", address: "Address",
};
export const DEFAULT_CHECKOUT_FIELD_ORDER: CheckoutFieldKey[] = [...CHECKOUT_FIELDS];

/** Keep known fields in saved order, append any missing in default order. */
export function normalizeCheckoutFieldOrder(raw: unknown): CheckoutFieldKey[] {
  const seen = new Set<string>();
  const out: CheckoutFieldKey[] = [];
  if (Array.isArray(raw)) {
    for (const v of raw) {
      if (typeof v === "string" && (CHECKOUT_FIELDS as readonly string[]).includes(v) && !seen.has(v)) {
        seen.add(v); out.push(v as CheckoutFieldKey);
      }
    }
  }
  for (const f of CHECKOUT_FIELDS) if (!seen.has(f)) out.push(f);
  return out;
}
