/**
 * Bangladesh mobile numbers — same acceptance as EcoMate
 * (apps/backend phone-utils.normalizePhone): many input formats,
 * one canonical stored form.
 *
 * Accepted: 01712345678 · +8801712345678 · 8801712345678 ·
 * 1712345678 (bare, no trunk 0) — with spaces, dashes, dots or
 * parentheses anywhere, and Bangla digits (০১৭…) typed on BD keyboards.
 * Operator prefix must be 013–019 and length exact; anything else
 * (landline, 012…, short/long, letters) is invalid.
 * Canonical: +8801XXXXXXXXX.
 */
const BANGLA_DIGITS = "০১২৩৪৫৬৭৮৯";

function toAsciiDigits(input: string): string {
  return input.replace(/[০-৯]/g, (d) => String(BANGLA_DIGITS.indexOf(d)));
}

/** Canonical +8801XXXXXXXXX, or null when not a valid BD mobile. */
export function parseBdPhone(input: string): string | null {
  if (typeof input !== "string") return null;
  // EcoMate parity: strip everything except digits and a leading +.
  const cleaned = toAsciiDigits(input).replace(/[^\d+]/g, "");
  let national: string; // 1XXXXXXXXX (10 digits)
  if (/^\+8801[3-9]\d{8}$/.test(cleaned)) national = cleaned.slice(4);
  else if (/^8801[3-9]\d{8}$/.test(cleaned)) national = cleaned.slice(3);
  else if (/^01[3-9]\d{8}$/.test(cleaned)) national = cleaned.slice(1);
  else if (/^1[3-9]\d{8}$/.test(cleaned)) national = cleaned;
  else return null;
  return "+880" + national;
}

export function isValidBdPhone(phone: string): boolean {
  return parseBdPhone(phone) !== null;
}

/**
 * Canonical form for storage/lookup. Valid numbers always normalise
 * identically however they were typed; invalid input is returned
 * digit-stripped (callers that must reject use isValidBdPhone first).
 */
export function normalizePhone(phone: string): string {
  return parseBdPhone(phone) ?? toAsciiDigits(String(phone ?? "")).replace(/[^\d+]/g, "");
}

/** National display form 01XXXXXXXXX from any accepted input. */
export function formatBdPhoneNational(phone: string): string {
  const canonical = parseBdPhone(phone);
  return canonical ? "0" + canonical.slice(4) : phone;
}

export const BD_PHONE_HINT = "Enter a valid mobile number, e.g. 01712345678";
