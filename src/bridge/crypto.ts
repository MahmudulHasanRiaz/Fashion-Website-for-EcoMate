import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** Bridge v1 signing (protocol §2): hex HMAC-SHA256 over "{deliveryId}.{timestamp}.{rawBody}". */
export function signDelivery(secret: string, deliveryId: string, timestamp: number, rawBody: string): string {
  return createHmac("sha256", secret).update(`${deliveryId}.${timestamp}.${rawBody}`).digest("hex");
}
export type VerifyReason = "ok" | "no-secret-configured" | "missing-signature" | "missing-delivery-id" | "stale-timestamp" | "bad-signature";
export function verifyDelivery(
  secret: string | null | undefined,
  headers: { signature?: string | null; deliveryId?: string | null; timestamp?: string | null },
  rawBody: string,
  nowSec = Math.floor(Date.now() / 1000),
): VerifyReason {
  if (!secret) return "no-secret-configured";
  if (!headers.signature) return "missing-signature";
  if (!headers.deliveryId) return "missing-delivery-id";
  const ts = Number(headers.timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > 300) return "stale-timestamp";
  const expected = signDelivery(secret, headers.deliveryId, ts, rawBody);
  const a = Buffer.from(expected); const b = Buffer.from(headers.signature);
  return a.length === b.length && timingSafeEqual(a, b) ? "ok" : "bad-signature";
}
/** Contact-check signature (protocol §8): HMAC over "{phone}.{ip}.{timestamp}". */
export const signContactCheck = (secret: string, phone: string, ip: string, ts: number) =>
  createHmac("sha256", secret).update(`${phone}.${ip}.${ts}`).digest("hex");

export function bearerOk(header: string | null, expectedKey: string | null | undefined): boolean {
  if (!expectedKey || !header?.startsWith("Bearer ")) return false;
  const given = Buffer.from(header.slice(7)); const want = Buffer.from(expectedKey);
  return given.length === want.length && timingSafeEqual(given, want);
}
export const generateBridgeSecret = () => randomBytes(32).toString("base64url");
/** Price string "250.00" -> integer poisha. Never float money.
 *  Strict: grouped ("1,250.00"), >2 decimals, negative or non-numeric input
 *  throws RangeError so callers can answer 422 instead of storing mangled
 *  or negative prices. */
export function priceToPoisha(v: unknown): number {
  if (typeof v === "number") {
    if (!Number.isFinite(v) || v < 0) throw new RangeError(`invalid price: ${v}`);
    const poisha = Math.round(v * 100);
    if (Math.abs(v * 100 - poisha) > 1e-6) throw new RangeError(`invalid price: ${v}`);
    return poisha;
  }
  const s = typeof v === "string" ? v.trim() : "";
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) throw new RangeError(`invalid price: ${String(v)}`);
  return parseInt(m[1]!, 10) * 100 + parseInt((m[2] ?? "").padEnd(2, "0") || "0", 10);
}
export const poishaToPrice = (p: number) => (p / 100).toFixed(2);

/** Scrub token-like strings from log detail — secrets must never reach logs. */
export function scrubSecretText(text: string): string {
  return text
    .replace(/([?&](?:signature|token|key|secret)=)[^&\s]+/gi, "$1[redacted]")
    .replace(/\bBearer\s+\S+/gi, "Bearer [redacted]")
    .replace(/[A-Za-z0-9_-]{24,}/g, "[redacted]");
}
