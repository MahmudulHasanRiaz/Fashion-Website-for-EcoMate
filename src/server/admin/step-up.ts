import { sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { rateLimitDb } from "@/server/rate-limit";
import { loadRawSetting } from "@/server/settings/load";
import type { AuditActor } from "./audit";

/**
 * Step-up authentication for sensitive owner actions (audit M9): a stolen
 * 7-day session alone must not reveal/regenerate secrets, create staff, or
 * change storage/SMTP secrets. The owner re-enters their password; it is
 * verified against the Better Auth credential hash, rate-limited per actor.
 * Also enforces the optional "require 2FA for owner" policy for these
 * actions when the owner has switched it on.
 */
export async function ownerTwoFactorRequired(): Promise<boolean> {
  const v = await loadRawSetting<{ requireOwner2fa?: boolean }>("security").catch(() => null);
  return Boolean(v?.requireOwner2fa);
}

export async function verifyStepUp(
  actor: AuditActor & { twoFactorEnabled?: boolean | null },
  password: string | null | undefined,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!password) return { ok: false, error: "Enter your password to confirm this sensitive action." };
  if (!(await rateLimitDb("step-up", actor.id, 5, 5 * 60_000)))
    return { ok: false, error: "Too many password attempts. Wait a few minutes." };
  if ((actor.role ?? "owner") === "owner" && !actor.twoFactorEnabled &&
      await ownerTwoFactorRequired())
    return { ok: false, error: "Two-factor authentication is required for Owners on this store. Enable it under Users & security first." };
  try {
    const [rows] = await getDb().execute(
      sql`SELECT password FROM account WHERE user_id = ${actor.id} AND provider_id = 'credential' LIMIT 1`);
    const hash = (rows as unknown as { password?: string }[])[0]?.password;
    if (!hash) return { ok: false, error: "Password confirmation is not available for this account." };
    const { getAuth } = await import("@/server/auth/auth");
    const ctx = await getAuth().$context;
    const valid = await ctx.password.verify({ hash, password });
    return valid ? { ok: true } : { ok: false, error: "Password confirmation failed." };
  } catch {
    return { ok: false, error: "Password confirmation failed." };
  }
}

/** How fresh a session must be to count as re-authentication. */
export const STEP_UP_FRESH_MS = 15 * 60_000;
export function sessionIsFresh(
  sessionCreatedAt: Date | string | null | undefined,
  now: number = Date.now(),
): boolean {
  if (!sessionCreatedAt) return false;
  const t = new Date(sessionCreatedAt).getTime();
  return Number.isFinite(t) && now - t >= 0 && now - t <= STEP_UP_FRESH_MS;
}

/**
 * Step-up for sensitive actions whose forms may not carry a password field
 * yet (role changes, payment verification): a supplied password is verified
 * strictly; without one, only a freshly-authenticated session (signed in
 * within STEP_UP_FRESH_MS) passes. A stolen old session alone is refused
 * and told to sign in again — re-authentication either way.
 */
export async function verifyStepUpOrFreshSession(
  actor: AuditActor & { twoFactorEnabled?: boolean | null },
  password: string | null | undefined,
  sessionCreatedAt: Date | string | null | undefined,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (password) return verifyStepUp(actor, password);
  if (sessionIsFresh(sessionCreatedAt)) {
    // The owner-2FA policy still applies on the fresh-session path.
    if ((actor.role ?? "owner") === "owner" && !actor.twoFactorEnabled &&
        await ownerTwoFactorRequired())
      return { ok: false, error: "Two-factor authentication is required for Owners on this store. Enable it under Users & security first." };
    return { ok: true };
  }
  return { ok: false, error: "For security, sign in again (or confirm your password) before this sensitive action." };
}
