/**
 * Environment validation — fail fast at boot with a clear message instead of
 * a cryptic runtime error on the first request. Called from
 * src/instrumentation.ts when the server starts.
 *
 * Required in production; in development we only warn so the app shell can
 * render before the database is configured.
 */

const REQUIRED = [
  ["DATABASE_URL", "MySQL connection string, e.g. mysql://user:pass@host:3306/dbname"],
  ["BETTER_AUTH_SECRET", "long random string for auth sessions"],
  ["BETTER_AUTH_URL", "public URL of the store, e.g. https://shop.example.com"],
  ["APP_SECRET", "long random string used to encrypt stored secrets (R2/SMTP/bridge)"],
  ["CRON_SECRET", "long random string protecting /api/cron/outbox"],
] as const;

export function validateEnv(): void {
  const missing = REQUIRED.filter(([key]) => !process.env[key]?.trim());
  if (missing.length === 0) return;

  const lines = missing.map(([key, hint]) => `  - ${key}: ${hint}`).join("\n");
  const message =
    `Missing required environment variables:\n${lines}\n` +
    `Copy .env.example to .env.local (or set them in your hosting panel) and restart.`;

  if (process.env.NODE_ENV === "production") {
    throw new Error(message);
  }
  console.warn(`[env] ${message}`);
}
