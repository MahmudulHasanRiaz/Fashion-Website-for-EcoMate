import { getAuth } from "@/server/auth/auth";
import { MAX_BODY_BYTES, bodyTooLarge } from "@/server/http";
import { clientIp, rateLimitDb, tooManyRequests } from "@/server/rate-limit";
export const dynamic = "force-dynamic";
export async function GET(req: Request) { return getAuth().handler(req); }

/** Credential endpoints get a DB-backed limiter in front of Better Auth
 *  (whose own limiter is per-process memory): limits survive restarts and
 *  hold across workers. Per-IP for all of them, plus per-account for
 *  sign-in so one account cannot be brute-forced from rotating IPs. */
const CREDENTIAL_PATHS = [
  "/sign-in/email", "/sign-up/email", "/forget-password",
  "/request-password-reset", "/reset-password", "/two-factor/verify-totp",
  "/two-factor/verify-backup-code", "/send-verification-email",
];
export async function POST(req: Request) {
  if (Number(req.headers.get("content-length")) > MAX_BODY_BYTES) return bodyTooLarge();
  const path = new URL(req.url).pathname;
  if (CREDENTIAL_PATHS.some((p) => path.endsWith(p))) {
    if (!(await rateLimitDb("auth-credential", clientIp(req), 20, 60_000)))
      return tooManyRequests();
    if (path.endsWith("/sign-in/email")) {
      // Peek at the email on a clone; the original body goes to Better Auth.
      const email = await req.clone().json()
        .then((b: { email?: unknown }) =>
          typeof b?.email === "string" ? b.email.trim().toLowerCase().slice(0, 254) : "")
        .catch(() => "");
      if (email && !(await rateLimitDb("auth-signin-account", email, 10, 600_000)))
        return tooManyRequests();
    }
  }
  return getAuth().handler(req);
}
