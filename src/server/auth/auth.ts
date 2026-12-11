import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { twoFactor } from "better-auth/plugins";
import { getDb } from "@/server/db";
import { schema } from "@/server/db/schema";

export const STAFF_ROLES = ["owner", "manager", "staff"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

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
        const { sendStoreEmail } = await import("@/server/mail");
        const { loadStoreConfig } = await import("@/server/settings/load");
        const config = await loadStoreConfig().catch(() => null);
        const storeName = config?.storeName ?? "Fashion Store";
        const result = await sendStoreEmail({
          to: user.email,
          subject: `Reset your ${storeName} password`,
          text: [
            `Hello ${user.name || "there"},`,
            "",
            `We received a request to reset your ${storeName} password.`,
            "Open this link to choose a new password (valid for 1 hour):",
            url,
            "",
            "If you did not ask for this, you can ignore this email.",
          ].join("\n"),
        });
        if (!result.sent) console.warn(`Password reset email not sent (${result.reason}): SMTP not configured or failed.`);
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
