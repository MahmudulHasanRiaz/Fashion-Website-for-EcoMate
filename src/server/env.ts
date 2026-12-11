/**
 * Environment validation — fail fast at boot with a clear message instead of
 * a cryptic runtime error on the first request. Called from
 * src/instrumentation.ts when the server starts.
 *
 * Strength rules (audit M8/O5): secrets >= 32 chars and pairwise distinct,
 * BETTER_AUTH_URL https in production, ALLOW_PRIVATE_OUTBOUND hard-fails in
 * production (it disables the SSRF guard), boolean envs must be true/false.
 * Warnings (never fatal): remote DATABASE_URL without TLS params, localhost
 * public URLs in production, TRUST_PROXY unset.
 * Required in production; in development we only warn so the app shell can
 * render before the database is configured.
 */

const REQUIRED = [
  ["DATABASE_URL", "MySQL connection string, e.g. mysql://user:pass@localhost:3306/store"],
  ["BETTER_AUTH_SECRET", "long random string for auth sessions (32+ chars)"],
  ["BETTER_AUTH_URL", "public URL of the store, e.g. https://shop.example.com"],
  ["APP_SECRET", "long random string used to encrypt stored secrets (R2/SMTP/bridge), 32+ chars"],
  ["CRON_SECRET", "long random string protecting /api/cron/outbox (32+ chars)"],
] as const;

const SECRET_KEYS = ["BETTER_AUTH_SECRET", "APP_SECRET", "CRON_SECRET"] as const;
const BOOLEAN_KEYS = ["TRUST_PROXY", "TRUST_CLOUDFLARE_IP", "ALLOW_PRIVATE_OUTBOUND"] as const;

export interface EnvReport { errors: string[]; warnings: string[] }

/** Pure validation (unit-tested); env is injectable. */
export function checkEnv(env: NodeJS.ProcessEnv): EnvReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const prod = env.NODE_ENV === "production";

  for (const [key, hint] of REQUIRED) {
    if (!env[key]?.trim()) errors.push(`${key} is missing (${hint})`);
  }
  for (const key of SECRET_KEYS) {
    const v = env[key]?.trim();
    if (v && v.length < 32)
      errors.push(`${key} is too short (${v.length} chars) — use 32+ random chars, e.g. openssl rand -base64 32`);
  }
  const seen = new Map<string, string>();
  for (const key of SECRET_KEYS) {
    const v = env[key]?.trim();
    if (!v) continue;
    const other = seen.get(v);
    if (other) errors.push(`${key} and ${other} must be different values`);
    else seen.set(v, key);
  }
  for (const key of BOOLEAN_KEYS) {
    const v = env[key];
    if (v !== undefined && v !== "" && v !== "true" && v !== "false")
      errors.push(`${key} must be exactly "true" or "false" (got "${v}") — anything else silently means false`);
  }
  if (env.ALLOW_PRIVATE_OUTBOUND === "true") {
    if (prod) errors.push("ALLOW_PRIVATE_OUTBOUND=true is forbidden in production — it disables the SSRF guard");
    else warnings.push("ALLOW_PRIVATE_OUTBOUND=true (dev only): SSRF guard is off for outbound calls");
  }
  const authUrl = env.BETTER_AUTH_URL?.trim();
  if (authUrl) {
    let parsed: URL | null = null;
    try { parsed = new URL(authUrl); } catch { errors.push("BETTER_AUTH_URL is not a valid URL"); }
    if (parsed) {
      if (prod && parsed.protocol !== "https:")
        errors.push("BETTER_AUTH_URL must be https:// in production (session cookies derive Secure from it)");
      if (prod && ["localhost", "127.0.0.1"].includes(parsed.hostname))
        warnings.push("BETTER_AUTH_URL points at localhost in production — set your real domain");
    }
  }
  const siteUrl = env.NEXT_PUBLIC_SITE_URL?.trim();
  if (prod && siteUrl) {
    try {
      const u = new URL(siteUrl);
      if (["localhost", "127.0.0.1"].includes(u.hostname))
        warnings.push("NEXT_PUBLIC_SITE_URL points at localhost in production — sitemap/SEO URLs will be wrong");
    } catch { warnings.push("NEXT_PUBLIC_SITE_URL is not a valid URL"); }
  }
  if (prod && !siteUrl)
    warnings.push("NEXT_PUBLIC_SITE_URL is unset — sitemap/robots may emit localhost URLs");
  const dbUrl = env.DATABASE_URL?.trim();
  if (dbUrl) {
    try {
      const u = new URL(dbUrl);
      const local = ["localhost", "127.0.0.1", "::1"].includes(u.hostname);
      const tls = /ssl|tls/i.test(u.search);
      if (!local && !tls)
        warnings.push("DATABASE_URL connects to a remote host without TLS parameters — credentials/data may traverse cleartext; add your host's SSL options if supported");
    } catch { errors.push("DATABASE_URL is not a valid URL"); }
  }
  if (prod && env.TRUST_PROXY !== "true")
    warnings.push("TRUST_PROXY is not \"true\" — if a proxy fronts this app, rate limits/blocked-IP checks cannot see real client IPs (admin/health will warn when forwarded headers arrive)");
  if (env.TRUST_CLOUDFLARE_IP === "true" && env.TRUST_PROXY !== "true")
    warnings.push("TRUST_CLOUDFLARE_IP=true has no effect without TRUST_PROXY=true; enable both only when Cloudflare fronts the app and the origin rejects non-Cloudflare traffic");
  const hops = env.TRUSTED_PROXY_HOPS;
  if (hops !== undefined && hops !== "" && !(Number.isInteger(Number(hops)) && Number(hops) >= 1 && Number(hops) <= 10))
    errors.push("TRUSTED_PROXY_HOPS must be an integer 1-10");
  return { errors, warnings };
}

export function validateEnv(): void {
  const { errors, warnings } = checkEnv(process.env);
  for (const w of warnings) console.warn(`[env] warning: ${w}`);
  if (errors.length === 0) return;
  const message =
    `Invalid environment configuration:\n${errors.map((e) => `  - ${e}`).join("\n")}\n` +
    `Copy .env.example to .env.local (or set them in your hosting panel) and restart.`;
  if (process.env.NODE_ENV === "production") throw new Error(message);
  console.warn(`[env] ${message}`);
}
