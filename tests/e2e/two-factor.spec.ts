import { createHmac } from "node:crypto";
import { expect, test } from "@playwright/test";

/**
 * Dedicated throwaway user per run: the shared E2E owner must never be left
 * with 2FA on (it would break the other admin specs), and a failed run must
 * not poison the next one. The login challenge code path is identical for
 * staff and customers; success is proven via the session endpoint because a
 * customer-role user is bounced out of /admin by the staff guard.
 */
const USER = {
  name: "2FA Tester",
  email: `two-factor-${Date.now()}@e2e.test`,
  password: "two-factor-pass-123",
};

/** RFC 6238 TOTP (SHA-1, 30s, 6 digits) from an otpauth:// URI. */
function totpCode(totpURI: string, atMs = Date.now()): string {
  const secret = new URL(totpURI).searchParams.get("secret")!;
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of secret.replace(/=+$/, "").toUpperCase()) {
    value = (value << 5) | alphabet.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  const counter = Math.floor(atMs / 30_000);
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", Buffer.from(bytes)).update(msg).digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const code = ((digest[offset]! & 0x7f) << 24) | (digest[offset + 1]! << 16) | (digest[offset + 2]! << 8) | digest[offset + 3]!;
  return String(code % 1_000_000).padStart(6, "0");
}

test("2FA: enrol, login challenge rejects wrong code, accepts TOTP and backup code", async ({ page }) => {
  const api = page.request;
  // Better Auth requires an Origin header on state-changing calls.
  const H = { origin: process.env.E2E_BASE_URL ?? "http://localhost:3100" };

  const signUp = await api.post("/api/auth/sign-up/email", { headers: H, data: USER });
  expect(signUp.ok()).toBeTruthy();
  const enable = await api.post("/api/auth/two-factor/enable", { headers: H, data: { password: USER.password } });
  expect(enable.ok()).toBeTruthy();
  const { totpURI, backupCodes } = (await enable.json()) as { totpURI: string; backupCodes: string[] };
  expect(totpURI).toContain("otpauth://");
  expect(backupCodes.length).toBeGreaterThan(0);
  const verify = await api.post("/api/auth/two-factor/verify-totp", { headers: H, data: { code: totpCode(totpURI) } });
  expect(verify.ok()).toBeTruthy();
  await api.post("/api/auth/sign-out", { headers: H, data: {} });

  const loginToChallenge = async () => {
    await page.goto("/admin/login");
    await page.getByLabel("Email").fill(USER.email);
    await page.getByLabel("Password").fill(USER.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Two-factor authentication" })).toBeVisible({ timeout: 15000 });
  };
  const expectSession = async () => {
    await expect
      .poll(async () => {
        const res = await api.get("/api/auth/get-session");
        const body = (await res.json().catch(() => null)) as { user?: { email?: string } } | null;
        return body?.user?.email ?? null;
      }, { timeout: 15000 })
      .toBe(USER.email);
  };

  // Password alone must stop at the challenge — no session yet.
  await loginToChallenge();
  const before = await api.get("/api/auth/get-session");
  expect(((await before.json().catch(() => null)) as { user?: unknown } | null)?.user ?? null).toBeNull();

  // Wrong code is rejected and stays on the challenge.
  await page.getByLabel("Authentication code").fill("000000");
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByText(/invalid/i).first()).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole("heading", { name: "Two-factor authentication" })).toBeVisible();

  // Correct TOTP completes sign-in.
  await page.getByLabel("Authentication code").fill(totpCode(totpURI));
  await page.getByRole("button", { name: "Verify" }).click();
  await expectSession();
  await api.post("/api/auth/sign-out", { headers: H, data: {} });

  // Recovery path: backup code also completes sign-in.
  await loginToChallenge();
  await page.getByRole("button", { name: /backup code/i }).click();
  await page.getByLabel("Backup code").fill(backupCodes[0]!);
  await page.getByRole("button", { name: "Verify" }).click();
  await expectSession();
});
