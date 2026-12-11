/** Bangladesh mobile numbers: 01[3-9]xxxxxxxx, optionally +880 / 880 prefixed. */
const BD_PHONE_RE = /^(?:\+?880|0)1[3-9]\d{8}$/;

export function isValidBdPhone(phone: string): boolean {
  return BD_PHONE_RE.test(phone.replace(/[\s()-]/g, ""));
}

/** Canonical +8801XXXXXXXXX form used for storage and order lookup. */
export function normalizePhone(phone: string): string {
  const digits = phone.replace(/[^\d]/g, "");
  if (digits.startsWith("880")) return "+" + digits;
  if (digits.startsWith("0")) return "+880" + digits.slice(1);
  return "+" + digits;
}

export const BD_PHONE_HINT = "Enter a valid mobile number, e.g. 01712345678";
