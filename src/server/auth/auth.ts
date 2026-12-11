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
    emailAndPassword: { enabled: true },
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
