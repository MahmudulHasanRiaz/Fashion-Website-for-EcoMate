import { isIP } from "node:net";
/**
 * In-memory fixed-window rate limiter (no Redis — shared hosting).
 * Per-process: correct for the single-Node-process deployment this starter
 * targets. Keyed by route bucket + client IP.
 *
 * Client-IP architecture (audit M2/C-13): forwarded headers are honoured
 * ONLY when TRUST_PROXY=true (a trusted proxy — Cloudflare/Caddy/nginx/
 * shared-hosting Apache — sits in front and appends/sets them). The client
 * IP is taken from the TRUSTED hop: CF-Connecting-IP when present (set by
 * Cloudflare, not appendable by clients), otherwise the X-Forwarded-For
 * entry TRUSTED_PROXY_HOPS from the end (default 1 = the entry our proxy
 * appended). The first XFF entry is client-controlled and never trusted.
 * When no IP can be derived the bucket does NOT collapse to the raw
 * per-IP limit store-wide: a degraded shared bucket at 10x the limit
 * applies, and health/admin warn when forwarded headers arrive untrusted.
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

export function trustProxyEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.TRUST_PROXY === "true";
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
  const cf = cleanIp(headers.get("cf-connecting-ip"));
  if (cf) return cf;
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
