import { createHmac, timingSafeEqual } from "node:crypto";
import { normalizePhone } from "@/lib/phone";

/**
 * Signed, EXPIRING order-access token: lets the confirmation/tracking
 * page open without putting the customer's phone in the URL.
 * Format v2.<expUnix>.<HMAC(number+phone+exp)> — 90 days, then the
 * customer re-enters number+phone on /orders for a fresh link (legacy
 * non-expiring v1 tokens are rejected for the same reason).
 * The token is exchanged once at /api/order-access/claim for an
 * httpOnly cookie scoped to the order page, then the browser lands on
 * the clean /order/<number> URL — so the token never sits in a URL
 * that tracking pixels (Meta/TikTok/GA4 PageView) can read.
 */
export const ORDER_ACCESS_TTL_MS = 90 * 24 * 60 * 60 * 1000;
function key(): string {
  const secret = process.env.APP_SECRET ?? process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("APP_SECRET is required for order access tokens");
  return secret;
}
const sign = (number: string, phone: string, exp: number): string =>
  createHmac("sha256", key())
    .update(`order-access:v2:${number}:${normalizePhone(phone)}:${exp}`)
    .digest("base64url");
export function createOrderAccessToken(
  number: string, phone: string, now: number = Date.now(),
): string {
  const exp = Math.floor((now + ORDER_ACCESS_TTL_MS) / 1000);
  return `v2.${exp}.${sign(number, phone, exp)}`;
}
/** Expiry (unix seconds) embedded in a token, or null when malformed. */
export function orderAccessTokenExpiry(token: string | undefined | null): number | null {
  const m = /^v2\.(\d{1,12})\.[A-Za-z0-9_-]+$/.exec(token ?? "");
  return m ? Number(m[1]) : null;
}
export function verifyOrderAccessToken(
  number: string, phone: string, token: string | undefined | null,
  now: number = Date.now(),
): boolean {
  const exp = orderAccessTokenExpiry(token);
  if (!exp || exp * 1000 <= now) return false; // expired / legacy / malformed
  try {
    const expected = Buffer.from(`v2.${exp}.${sign(number, phone, exp)}`);
    const given = Buffer.from(token!);
    return expected.length === given.length && timingSafeEqual(expected, given);
  } catch {
    return false;
  }
}
/** One-time exchange URL: sets the cookie, redirects to the clean URL. */
export const orderAccessClaimPath = (number: string, token: string): string =>
  `/api/order-access/claim?number=${encodeURIComponent(number)}&t=${encodeURIComponent(token)}`;
/** Cookie name scoped per order (path is scoped too, see claim route). */
export const orderAccessCookieName = (number: string): string =>
  `oa_${number.replace(/[^A-Za-z0-9]/g, "_").slice(0, 32)}`;

/**
 * 303 to the clean order URL with the token as httpOnly cookie.
 * MUST be a hand-built Response: Response.redirect() headers are
 * IMMUTABLE (fetch spec) — appending set-cookie throws TypeError,
 * which surfaced live as checkout ERR_HTTP_RESPONSE_CODE_FAILURE
 * after the order was created. Relative Location also keeps shared
 * hosting proxies (internal host/port) out of the redirect.
 */
export function orderAccessClaimResponse(
  number: string, token: string, secure: boolean, now: number = Date.now(),
): Response {
  const exp = orderAccessTokenExpiry(token) ?? Math.floor(now / 1000);
  const maxAge = Math.max(0, exp - Math.floor(now / 1000));
  return new Response(null, {
    status: 303,
    headers: {
      location: `/order/${encodeURIComponent(number)}`,
      "set-cookie":
        `${orderAccessCookieName(number)}=${encodeURIComponent(token)}; ` +
        `Path=/order/${encodeURIComponent(number)}; Max-Age=${maxAge}; ` +
        `HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`,
      "referrer-policy": "no-referrer",
      "cache-control": "no-store",
    },
  });
}
/** Relative 303 — never a bare 500 / browser error page. */
export const seeOther = (path: string): Response =>
  new Response(null, { status: 303, headers: { location: path, "cache-control": "no-store" } });
