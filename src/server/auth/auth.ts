import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { twoFactor } from "better-auth/plugins";
import { getDb } from "@/server/db";
import { schema } from "@/server/db/schema";
import { trustCloudflareIpEnabled, trustProxyEnabled, trustedProxies } from "@/server/rate-limit";

export const STAFF_ROLES = ["owner", "manager", "staff"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

/** Account email via store SMTP. Silent when unconfigured (no account
 *  enumeration, no crash); the forgot-password page explains the fallback. */
async function sendAuthEmail(
  kind: "reset" | "verify",
  user: { email: string; name?: string },
  url: string,
): Promise<void> {
  const { sendStoreEmail, buildAuthEmail } = await import("@/server/mail");
  const { loadStoreConfig } = await import("@/server/settings/load");
  const config = await loadStoreConfig().catch(() => null);
  const mail = buildAuthEmail({
    storeName: config?.storeName ?? "Fashion Store", kind,
    name: user.name, url, supportEmail: config?.storeEmail || undefined,
  });
  const result = await sendStoreEmail({ to: user.email, ...mail });
  if (!result.sent)
    console.warn(`Account email (${kind}) not sent (${result.reason}): SMTP not configured or failed.`);
}

function createAuth() {
  return betterAuth({
    database: drizzleAdapter(getDb(), { provider: "mysql", schema }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      // A reset must kill every existing session (audit H3): whoever held
      // a stolen 7-day session loses it the moment the owner resets.
      // (Option name verified in installed better-auth 1.7.30 types.)
      revokeSessionsOnPasswordReset: true,
      // Password reset email via the store's SMTP settings. When SMTP is not
      // configured we stay silent (no account enumeration, no crash) — the
      // forgot-password page tells the customer to contact the store.
      sendResetPassword: async ({ user, url }) => {
        await sendAuthEmail("reset", user, url);
      },
    },
    emailVerification: {
      // Sent on sign-up when SMTP is configured; sign-in is never blocked
      // on verification (guest/COD-first store), and an unconfigured SMTP
      // degrades silently instead of breaking registration.
      sendOnSignUp: true,
      sendVerificationEmail: async ({ user, url }) => {
        await sendAuthEmail("verify", user, url);
      },
    },
    // Login/sign-up brute-force protection (per IP). The auth route adds a
    // DB-backed limiter in front of credential endpoints; this is layer 2.
    rateLimit: { enabled: true, window: 60, max: 20 },
    // Client IP (audit M2): forwarded headers count only behind a trusted
    // proxy (TRUST_PROXY=true). CF-Connecting-IP is honoured only behind
    // the separate TRUST_CLOUDFLARE_IP=true opt-in (spoofable otherwise);
    // X-Forwarded-For resolves through trustedProxies so multi-hop chains
    // yield the real client instead of null (global bucket).
    advanced: {
      ipAddress: {
        ipAddressHeaders: !trustProxyEnabled() ? []
          : trustCloudflareIpEnabled() ? ["cf-connecting-ip", "x-forwarded-for"]
          : ["x-forwarded-for"],
        trustedProxies: trustedProxies(),
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      // Sensitive actions additionally step-up with password (step-up.ts);
      // freshAge bounds how old a session may be for BA sensitive ops.
      freshAge: 60 * 60,
    },
    user: {
      additionalFields: {
        role: { type: "string", required: false, defaultValue: "customer", input: false },
      },
    },
    plugins: [twoFactor({ issuer: "Fashion Store" })],
  });
}

let cached: ReturnType<typeof createAuth> | null = null;
/** Lazy singleton so builds without DATABASE_URL still succeed. */
export function getAuth() {
  if (!cached) cached = createAuth();
  return cached;
}
