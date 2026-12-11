import { getAuth } from "@/server/auth/auth";
import { BodyTooLargeError, MAX_BODY_BYTES, bodyTooLarge, readBodyCapped } from "@/server/http";
import { clientIp, rateLimitDb, tooManyRequests } from "@/server/rate-limit";
export const dynamic = "force-dynamic";
export async function GET(req: Request) { return getAuth().handler(req); }

/** Credential endpoints get a DB-backed limiter in front of Better Auth
 *  (whose own limiter is per-process memory): limits survive restarts and
 *  hold across workers. Per-IP for all of them, plus per-account for
 *  sign-in so one account cannot be brute-forced from rotating IPs.
 *  Includes authenticated credential changes (change-password, 2FA
 *  enable/disable/verify) — a stolen session must not brute-force them. */
const CREDENTIAL_PATHS = [
  "/sign-in/email", "/sign-up/email", "/forget-password",
  "/request-password-reset", "/reset-password", "/change-password",
  "/two-factor/verify-totp", "/two-factor/verify-backup-code",
  "/two-factor/enable", "/two-factor/disable", "/two-factor/get-totp-uri",
  "/two-factor/send-otp", "/send-verification-email",
];
export async function POST(req: Request) {
  // Hard cap incl. chunked bodies (no content-length to trust): read
  // capped, then hand Better Auth a fresh request with the same body.
  let raw: string;
  try { raw = await readBodyCapped(req, MAX_BODY_BYTES); }
  catch (e) { if (e instanceof BodyTooLargeError) return bodyTooLarge(); throw e; }
  const path = new URL(req.url).pathname;
  if (CREDENTIAL_PATHS.some((p) => path.endsWith(p))) {
    if (!(await rateLimitDb("auth-credential", clientIp(req), 20, 60_000)))
      return tooManyRequests();
    if (path.endsWith("/sign-in/email")) {
      let email = "";
      try {
        const b = JSON.parse(raw) as { email?: unknown };
        if (typeof b?.email === "string") email = b.email.trim().toLowerCase().slice(0, 254);
      } catch { /* Better Auth validates */ }
      if (email && !(await rateLimitDb("auth-signin-account", email, 10, 600_000)))
        return tooManyRequests();
    }
  }
  const headers = new Headers(req.headers);
  headers.delete("content-length");
  return getAuth().handler(new Request(req.url, { method: "POST", headers, body: raw || undefined }));
}
