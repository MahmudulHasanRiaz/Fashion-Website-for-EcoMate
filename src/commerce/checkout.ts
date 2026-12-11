/** Pure checkout helpers (unit-tested). */
export const isValidIdempotencyKey = (v: unknown): v is string =>
  typeof v === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(v);
/** Manual-payment transaction ids are case-insensitive at bKash/Nagad. */
export const normalizeTransactionId = (v: unknown): string =>
  typeof v === "string" ? v.trim().toUpperCase().slice(0, 128) : "";
/** Signed-int poisha columns: reject totals that cannot be stored. */
export const MAX_POISHA = 2_147_483_647;
export const qtyError = (qty: unknown): string | null => {
  if (!Number.isInteger(qty) || (qty as number) < 1) return "Quantity must be at least 1";
  if ((qty as number) > 99) return "Quantity cannot be more than 99 per item";
  return null;
};
