import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/**
 * SSRF guard for outbound requests to operator/EcoMate-supplied URLs
 * (webhook delivery, contact-check, media url-fetch, R2 endpoint, SMTP host).
 *
 * Default: only public addresses may be contacted. Private, loopback,
 * link-local (incl. cloud metadata 169.254.169.254), CGNAT, multicast and
 * reserved ranges are blocked, for both literal IPs and DNS names (every
 * resolved address must be public — one private answer poisons the name).
 *
 * Local development override: ALLOW_PRIVATE_OUTBOUND=true in .env.local.
 * Never set it in production.
 *
 * Residual risk (documented): DNS is resolved here and again by fetch, so a
 * hostile name could rebind between the two lookups (TOCTOU). Full pinning
 * needs a custom agent; the guard still stops the realistic attacks
 * (metadata endpoints, internal panels, localhost services).
 */

export function privateOutboundAllowed(): boolean {
  return process.env.ALLOW_PRIVATE_OUTBOUND === "true";
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let n = 0;
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const v = Number(p);
    if (v > 255) return null;
    n = n * 256 + v;
  }
  return n >>> 0;
}

const V4_BLOCKED: Array<[string, number]> = [
  ["0.0.0.0", 8], // "this host" / unspecified
  ["10.0.0.0", 8], // private
  ["100.64.0.0", 10], // CGNAT shared address space
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local incl. cloud metadata
  ["172.16.0.0", 12], // private
  ["192.0.0.0", 24], // IETF special registry
  ["192.0.2.0", 24], // TEST-NET-1 documentation
  ["192.88.99.0", 24], // 6to4 relay anycast (deprecated)
  ["192.168.0.0", 16], // private
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // TEST-NET-2 documentation
  ["203.0.113.0", 24], // TEST-NET-3 documentation
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved (incl. 255.255.255.255)
];

/** True when the IP literal is not a public unicast address. */
export function isNonPublicIp(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) {
    const n = ipv4ToInt(ip);
    if (n === null) return true;
    return V4_BLOCKED.some(([base, bits]) => {
      const b = ipv4ToInt(base)!;
      const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
      return (n & mask) === (b & mask);
    });
  }
  if (kind === 6) {
    const lower = ip.toLowerCase();
    // IPv4-mapped / compatible forms: judge by the embedded IPv4.
    const mapped = lower.match(/^(?:::ffff:|::)(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isNonPublicIp(mapped[1]!);
    if (lower === "::" || lower === "::1") return true; // unspecified / loopback
    const head = lower.split(":")[0] ?? "";
    const first = parseInt(head || "0", 16);
    if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 unique-local
    if ((first & 0xff00) === 0xff00) return true; // ff00::/8 multicast
    if (lower.startsWith("2001:db8:") || lower === "2001:db8::") return true; // documentation
    if (lower.startsWith("64:ff9b:")) return true; // NAT64 translation of embedded v4
    return false;
  }
  return true; // not an IP literal at all — caller must resolve first
}

/**
 * Throws unless `rawUrl` is http(s) and every address it resolves to is
 * public. Returns the parsed URL on success.
 */
export async function assertPublicUrl(rawUrl: string): Promise<URL> {
  const url = new URL(rawUrl);
  if (url.protocol !== "https:" && url.protocol !== "http:")
    throw new Error(`Blocked outbound URL scheme: ${url.protocol}`);
  if (privateOutboundAllowed()) return url;
  await assertPublicHost(url.hostname);
  return url;
}

/** Throws unless the host (name or IP literal) resolves only to public IPs. */
export async function assertPublicHost(hostname: string): Promise<void> {
  if (privateOutboundAllowed()) return;
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal"))
    throw new Error(`Blocked outbound host: ${hostname}`);
  if (isIP(host)) {
    if (isNonPublicIp(host)) throw new Error(`Blocked non-public outbound IP: ${hostname}`);
    return;
  }
  let addresses: Array<{ address: string }>;
  try {
    addresses = await lookup(host, { all: true, verbatim: true });
  } catch {
    throw new Error(`Could not resolve outbound host: ${hostname}`);
  }
  if (addresses.length === 0) throw new Error(`Could not resolve outbound host: ${hostname}`);
  for (const { address } of addresses)
    if (isNonPublicIp(address))
      throw new Error(`Blocked outbound host ${hostname}: resolves to non-public ${address}`);
}
