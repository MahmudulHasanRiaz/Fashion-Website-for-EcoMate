import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { twoFactor } from "better-auth/plugins";
import { getDb } from "@/server/db";
import { schema } from "@/server/db/schema";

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
    // Login/sign-up brute-force protection (per IP, in-memory).
    rateLimit: { enabled: true, window: 60, max: 20 },
    // X-Forwarded-For only counts when a trusted proxy sets it (TRUST_PROXY).
    advanced: {
      ipAddress: {
        ipAddressHeaders: process.env.TRUST_PROXY === "true" ? ["x-forwarded-for"] : [],
      },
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
