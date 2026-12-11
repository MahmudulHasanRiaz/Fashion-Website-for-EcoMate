import { createHmac, timingSafeEqual } from "node:crypto";
import { normalizePhone } from "@/lib/phone";

/** Signed opaque order-access token: lets the confirmation/tracking page
 *  open without putting the customer's phone number in the URL (where it
 *  leaked to pixels, history and logs). HMAC over number+phone, keyed by
 *  APP_SECRET with domain separation. No expiry: order tracking links are
 *  long-lived by design; the token reveals nothing and cannot be forged
 *  or enumerated without the secret. */
function key(): string {
  const secret = process.env.APP_SECRET ?? process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("APP_SECRET is required for order access tokens");
  return secret;
}
export function createOrderAccessToken(number: string, phone: string): string {
  return createHmac("sha256", key())
    .update(`order-access:v1:${number}:${normalizePhone(phone)}`)
    .digest("base64url");
}
export function verifyOrderAccessToken(number: string, phone: string, token: string | undefined | null): boolean {
  if (!token) return false;
  try {
    const expected = Buffer.from(createOrderAccessToken(number, phone));
    const given = Buffer.from(token);
    return expected.length === given.length && timingSafeEqual(expected, given);
  } catch {
    return false;
  }
}
