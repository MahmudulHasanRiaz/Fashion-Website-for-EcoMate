/**
 * In-memory fixed-window rate limiter (no Redis — shared hosting).
 * Per-process: correct for the single-Node-process deployment this starter
 * targets. Keyed by route bucket + client IP.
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
  const current = windows.get(key);
  if (!current || current.resetAt <= now) {
    windows.set(key, { count: 1, resetAt: now + windowMs });
    // Opportunistic cleanup so the map cannot grow unbounded.
    if (windows.size > 10_000) {
      for (const [k, w] of windows) if (w.resetAt <= now) windows.delete(k);
    }
    return true;
  }
  current.count += 1;
  return current.count <= limit;
}

/**
 * Client IP for rate limiting / blocked-IP checks / attribution.
 *
 * X-Forwarded-For is attacker-controlled unless a trusted proxy sets it, so
 * it is honoured ONLY when TRUST_PROXY=true (set this when the app runs
 * behind Cloudflare, Caddy/nginx, or shared-hosting Apache proxying — the
 * normal production setups; see docs/getting-started.md). Default off:
 * returns null and rate limits fall back to a shared bucket rather than
 * trusting a spoofable header.
 */
export function clientIp(req: Request): string | null {
  if (process.env.TRUST_PROXY !== "true") return null;
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
}

export function tooManyRequests(): Response {
  return Response.json(
    { error: "Too many requests. Please wait a moment and try again." },
    { status: 429, headers: { "Retry-After": "60" } },
  );
}
