import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { sql } from "drizzle-orm";
/**
 * Fixed-window rate limiting (no Redis — shared hosting).
 * - rateLimit(): in-memory, per-process. Fine for low-risk buckets.
 * - rateLimitDb(): DB-backed (rate_limits table, created lazily — no
 *   migration needed), so sensitive buckets (login/setup/order-access/
 *   coupon/contact) survive restarts and hold across processes/workers.
 *   Falls back to the in-memory limiter when the DB is unreachable, so a
 *   DB outage degrades the limit instead of removing it.
 *
 * Client-IP architecture (audit M2/C-13): forwarded headers are honoured
 * ONLY when TRUST_PROXY=true (a trusted proxy — Caddy/nginx/shared-hosting
 * Apache — sits in front and appends/sets them). CF-Connecting-IP is
 * trusted ONLY behind the separate explicit TRUST_CLOUDFLARE_IP=true flag:
 * TRUST_PROXY alone must not make a client-supplied CF header authoritative
 * when the origin is reachable directly (anyone could spoof it and rotate
 * rate-limit buckets). Set TRUST_CLOUDFLARE_IP=true only when Cloudflare
 * fronts the app AND the origin rejects non-Cloudflare traffic. Otherwise
 * the IP is the X-Forwarded-For entry TRUSTED_PROXY_HOPS from the end
 * (default 1 = the entry our proxy appended); the first XFF entry is
 * client-controlled and never trusted. When no IP can be derived the
 * bucket does NOT collapse to the raw per-IP limit store-wide: a degraded
 * shared bucket at 10x the limit applies, and health/admin warn when
 * forwarded headers arrive untrusted.
 */

type Window = { count: number; resetAt: number };
const windows = new Map<string, Window>();

/** Returns true when the request is allowed, false when over the limit. */
export function rateLimit(
  bucket: string,
  ip: string | null,
  limit: number,
  windowMs: number,
): boolean {
  const now = Date.now();
  const key = `${bucket}:${ip ?? "unknown"}`;
  const effectiveLimit = ip ? limit : limit * 10; // degraded, not a store-wide lockout
  const current = windows.get(key);
  if (!current || current.resetAt <= now) {
    windows.set(key, { count: 1, resetAt: now + windowMs });
    if (windows.size > 10_000) {
      for (const [k, w] of windows) if (w.resetAt <= now) windows.delete(k);
    }
    return true;
  }
  current.count += 1;
  return current.count <= effectiveLimit;
}

let rateTableReady: Promise<void> | null = null;
async function ensureRateLimitTable(): Promise<void> {
  if (!rateTableReady) {
    rateTableReady = (async () => {
      const { getDb } = await import("@/server/db");
      await getDb().execute(sql`CREATE TABLE IF NOT EXISTS rate_limits (
        bucket_key CHAR(64) NOT NULL PRIMARY KEY,
        bucket VARCHAR(64) NOT NULL,
        count INT NOT NULL DEFAULT 0,
        reset_at DATETIME(3) NOT NULL,
        KEY rate_limits_reset_idx (reset_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    })().catch((e) => { rateTableReady = null; throw e; });
  }
  return rateTableReady;
}

/** DB-backed fixed-window limiter for sensitive endpoints. The key is
 *  hashed before storage so phone/email/IP identifiers never sit in the
 *  table in plain text. Returns true when allowed. */
export async function rateLimitDb(
  bucket: string,
  key: string | null,
  limit: number,
  windowMs: number,
): Promise<boolean> {
  const effectiveLimit = key ? limit : limit * 10; // degraded, not a lockout
  try {
    const { getDb, isDbConfigured } = await import("@/server/db");
    if (!isDbConfigured()) return rateLimit(bucket, key, limit, windowMs);
    await ensureRateLimitTable();
    const db = getDb();
    const bucketKey = createHash("sha256").update(`${bucket}:${key ?? "unknown"}`).digest("hex");
    const now = new Date();
    const resetAt = new Date(now.getTime() + windowMs);
    // Atomic upsert: expired window resets to 1, live window increments.
    // Assignment order matters (MySQL evaluates left to right): count is
    // decided against the OLD reset_at before reset_at itself is updated.
    await db.execute(sql`INSERT INTO rate_limits (bucket_key, bucket, count, reset_at)
      VALUES (${bucketKey}, ${bucket.slice(0, 64)}, 1, ${resetAt})
      ON DUPLICATE KEY UPDATE
        count = IF(reset_at <= ${now}, 1, count + 1),
        reset_at = IF(reset_at <= ${now}, VALUES(reset_at), reset_at)`);
    const [rows] = await db.execute(
      sql`SELECT count FROM rate_limits WHERE bucket_key = ${bucketKey} LIMIT 1`);
    const count = Number((rows as unknown as { count?: number }[])[0]?.count ?? 1);
    return count <= effectiveLimit;
  } catch {
    // DB down / table unavailable: keep a per-process limit rather than none.
    return rateLimit(bucket, key, limit, windowMs);
  }
}

export function trustProxyEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.TRUST_PROXY === "true";
}
/** CF-Connecting-IP trust is a SEPARATE explicit opt-in (see header). */
export function trustCloudflareIpEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.TRUST_CLOUDFLARE_IP === "true";
}
export function trustedProxyHops(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.TRUSTED_PROXY_HOPS);
  return Number.isInteger(n) && n >= 1 && n <= 10 ? n : 1;
}
/** CIDRs Better Auth should treat as trusted appending proxies. */
export function trustedProxies(env: NodeJS.ProcessEnv = process.env): string[] {
  if (!trustProxyEnabled(env)) return [];
  const configured = (env.TRUSTED_PROXIES ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (configured.length) return configured;
  // Default: the proxy is on this host / private network (shared hosting,
  // Caddy/nginx on the same VPS). Public proxy IPs should be listed in
  // TRUSTED_PROXIES explicitly.
  return ["127.0.0.1", "::1", "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"];
}

const cleanIp = (v: string | null | undefined): string | null => {
  const ip = v?.trim().replace(/^\[|\]$/g, "").split("%")[0] ?? "";
  return ip && isIP(ip) ? ip : null;
};

/** Pure IP derivation (unit-tested). headers: lowercase name -> value. */
export function deriveClientIp(
  headers: { get(name: string): string | null },
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  if (!trustProxyEnabled(env)) return null;
  if (trustCloudflareIpEnabled(env)) {
    const cf = cleanIp(headers.get("cf-connecting-ip"));
    if (cf) return cf;
  }
  const xff = headers.get("x-forwarded-for");
  if (xff) {
    const parts = xff.split(",").map((p) => p.trim()).filter(Boolean);
    const idx = parts.length - trustedProxyHops(env);
    const ip = cleanIp(parts[Math.max(0, idx)]);
    if (ip) return ip;
  }
  return cleanIp(headers.get("x-real-ip"));
}

export function clientIp(req: Request): string | null {
  return deriveClientIp(req.headers);
}

/** True when forwarded headers arrive but TRUST_PROXY is off — the classic
 *  misconfiguration that silently degrades rate limits/blocked-IP checks. */
export function forwardedHeadersUntrusted(req: Request): boolean {
  return !trustProxyEnabled() &&
    Boolean(req.headers.get("x-forwarded-for") || req.headers.get("cf-connecting-ip"));
}
export const TRUST_PROXY_WARNING =
  "Forwarded IP headers are arriving but TRUST_PROXY is not \"true\": rate limits and blocked-IP checks cannot see real client IPs. Set TRUST_PROXY=true if a trusted proxy (Cloudflare/Caddy/nginx/hosting Apache) fronts this app.";

export function tooManyRequests(): Response {
  return Response.json(
    { error: "Too many requests. Please wait a moment and try again." },
    { status: 429, headers: { "Retry-After": "60", "Cache-Control": "no-store" } },
  );
}
