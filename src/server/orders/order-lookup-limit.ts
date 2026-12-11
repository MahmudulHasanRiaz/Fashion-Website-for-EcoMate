import { normalizePhone } from "@/lib/phone";
import { rateLimitDb } from "@/server/rate-limit";

/**
 * The ONE rate limit for guest order lookup by number + phone (audit H1).
 * Order numbers are predictable (date-serial), so every surface that
 * verifies a phone against an order — the POST /api/order-access form AND
 * the legacy GET ?number&phone / ?phone= links — must share these exact
 * buckets, or the legacy path becomes an unthrottled phone-guessing oracle
 * that bypasses the POST limit. Returns true when allowed.
 */
export async function checkOrderLookupLimit(
  ip: string | null,
  phone: string,
): Promise<boolean> {
  if (!(await rateLimitDb("order-lookup", ip, 10, 60_000))) return false;
  if (phone && !(await rateLimitDb("order-lookup-phone", normalizePhone(phone), 10, 600_000)))
    return false;
  return true;
}
