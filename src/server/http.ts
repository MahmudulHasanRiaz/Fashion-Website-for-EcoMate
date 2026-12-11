import { randomUUID } from "node:crypto";
/**
 * Shared HTTP hardening for route handlers: pre-auth body size caps
 * (content-length + streaming), Origin check for public POST APIs,
 * structured request logging with request ids (audit M3/m7/O7).
 */
export const MAX_BODY_BYTES = 256 * 1024; // matches outbound webhook cap

export class BodyTooLargeError extends Error {
  constructor() { super("Request body too large"); }
}

/** Read a request body with a hard byte cap BEFORE auth/parsing work.
 *  Rejects on an oversized content-length without reading, and aborts the
 *  stream as soon as the cap is exceeded (chunked bodies included). */
export async function readBodyCapped(req: Request, maxBytes = MAX_BODY_BYTES): Promise<string> {
  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) throw new BodyTooLargeError();
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new BodyTooLargeError();
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function readJsonCapped<T = Record<string, unknown>>(
  req: Request, maxBytes = MAX_BODY_BYTES,
): Promise<T | null> {
  const raw = await readBodyCapped(req, maxBytes); // throws BodyTooLargeError
  if (!raw.trim()) return null;
  try { return JSON.parse(raw) as T; } catch { return null; }
}

export function bodyTooLarge(): Response {
  return Response.json(
    { error: "Request body too large" },
    { status: 413, headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * Origin check for state-changing public APIs (audit m7): a cross-site
 * form/fetch POST (text/plain, no preflight) must not reach handlers.
 * Same-origin browsers always send Origin on POST; non-browser clients
 * (no Origin) are allowed — they cannot ride a victim's browser/IP.
 * Behind a proxy the Host header is the public host (forwarded by every
 * documented setup); BETTER_AUTH_URL/NEXT_PUBLIC_SITE_URL origins are
 * also accepted for split-host setups.
 */
export function originAllowed(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  let originHost: string;
  try { originHost = new URL(origin).host; } catch { return false; }
  const hosts = new Set<string>();
  const host = req.headers.get("host");
  if (host) hosts.add(host);
  try { hosts.add(new URL(req.url).host); } catch { /* ignore */ }
  for (const key of ["BETTER_AUTH_URL", "NEXT_PUBLIC_SITE_URL"] as const) {
    const v = process.env[key];
    if (v) { try { hosts.add(new URL(v).host); } catch { /* ignore */ } }
  }
  return hosts.has(originHost);
}
export function forbiddenOrigin(): Response {
  return Response.json(
    { error: "Cross-site request rejected" },
    { status: 403, headers: { "Cache-Control": "no-store" } },
  );
}

/** Structured one-line JSON log with request id; never log secrets/PII. */
export function logEvent(
  level: "info" | "warn" | "error",
  event: string,
  fields: Record<string, string | number | boolean | null | undefined> = {},
): void {
  const line = JSON.stringify({
    ts: new Date().toISOString(), level, event,
    requestId: fields.requestId ?? randomUUID().slice(0, 8),
    ...Object.fromEntries(Object.entries(fields).filter(([k]) => k !== "requestId")),
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}
export const newRequestId = () => randomUUID().slice(0, 8);
