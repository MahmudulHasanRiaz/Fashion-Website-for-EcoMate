import { describe, expect, it } from "vitest";
import { deriveClientIp, forwardedHeadersUntrusted, rateLimit, trustedProxies } from "@/server/rate-limit";
import { BodyTooLargeError, MAX_BODY_BYTES, originAllowed, readBodyCapped, readJsonCapped } from "@/server/http";
import { checkEnv } from "@/server/env";
import { maskPhone, sanitizeContentLink, sanitizeImageUrl, validPixelId } from "@/lib/validate";
import { imageDimensions, r2ConfigError } from "@/server/storage";
import { toCsv } from "@/commerce/report";
import { safePage, safePerPage } from "@/server/catalog/queries";

const headers = (init: Record<string, string>) => new Headers(init);
const env = (init: Record<string, string>) => init as NodeJS.ProcessEnv;

describe("client IP architecture (M2/C-13)", () => {
  it("ignores forwarded headers when TRUST_PROXY is off", () => {
    expect(deriveClientIp(headers({ "x-forwarded-for": "1.2.3.4" }), env({}))).toBeNull();
    expect(forwardedHeadersUntrusted(
      new Request("https://shop.test/", { headers: { "x-forwarded-for": "1.2.3.4" } }),
    )).toBe(true);
  });
  it("takes the trusted (last) XFF hop, never the spoofable first entry", () => {
    const h = headers({ "x-forwarded-for": "6.6.6.6, 203.0.113.9" });
    expect(deriveClientIp(h, env({ TRUST_PROXY: "true" }))).toBe("203.0.113.9");
    expect(deriveClientIp(h, env({ TRUST_PROXY: "true", TRUSTED_PROXY_HOPS: "2" }))).toBe("6.6.6.6");
  });
  it("trusts CF-Connecting-IP only behind TRUST_CLOUDFLARE_IP, validates IP shape", () => {
    const h = headers({ "cf-connecting-ip": "198.51.100.7", "x-forwarded-for": "6.6.6.6" });
    // TRUST_PROXY alone: CF header is spoofable, XFF trusted hop wins.
    expect(deriveClientIp(h, env({ TRUST_PROXY: "true" }))).toBe("6.6.6.6");
    expect(deriveClientIp(h, env({ TRUST_PROXY: "true", TRUST_CLOUDFLARE_IP: "true" })))
      .toBe("198.51.100.7");
    expect(deriveClientIp(h, env({ TRUST_CLOUDFLARE_IP: "true" }))).toBeNull();
    expect(deriveClientIp(headers({ "x-forwarded-for": "not-an-ip" }),
      env({ TRUST_PROXY: "true" }))).toBeNull();
  });
  it("trustedProxies defaults to private ranges, honours explicit list", () => {
    expect(trustedProxies(env({}))).toEqual([]);
    expect(trustedProxies(env({ TRUST_PROXY: "true" }))).toContain("127.0.0.1");
    expect(trustedProxies(env({ TRUST_PROXY: "true", TRUSTED_PROXIES: "192.0.2.1" })))
      .toEqual(["192.0.2.1"]);
  });
  it("unknown-IP bucket is degraded (10x), not the raw store-wide limit", () => {
    const bucket = `test-unknown-${Date.now()}`;
    for (let i = 0; i < 50; i++) expect(rateLimit(bucket, null, 5, 60_000)).toBe(true);
    expect(rateLimit(bucket, null, 5, 60_000)).toBe(false);
  });
});

describe("body size caps pre-auth (M3)", () => {
  it("rejects oversized content-length without reading", async () => {
    const req = new Request("https://shop.test/api/checkout", {
      method: "POST", body: "x".repeat(10),
      headers: { "content-length": String(MAX_BODY_BYTES + 1) },
    });
    await expect(readBodyCapped(req)).rejects.toBeInstanceOf(BodyTooLargeError);
  });
  it("aborts streaming bodies over the cap", async () => {
    const req = new Request("https://shop.test/api/checkout", {
      method: "POST", body: "x".repeat(MAX_BODY_BYTES + 100),
    });
    await expect(readBodyCapped(req)).rejects.toBeInstanceOf(BodyTooLargeError);
  });
  it("parses normal JSON and returns null for garbage", async () => {
    const ok = new Request("https://shop.test/", { method: "POST", body: JSON.stringify({ a: 1 }) });
    await expect(readJsonCapped(ok)).resolves.toEqual({ a: 1 });
    const bad = new Request("https://shop.test/", { method: "POST", body: "nope" });
    await expect(readJsonCapped(bad)).resolves.toBeNull();
  });
});

describe("origin check (m7)", () => {
  it("allows same-origin and no-origin, rejects cross-site", () => {
    expect(originAllowed(new Request("https://shop.test/api/checkout", {
      method: "POST", headers: { origin: "https://shop.test", host: "shop.test" },
    }))).toBe(true);
    expect(originAllowed(new Request("https://shop.test/api/checkout", { method: "POST" }))).toBe(true);
    expect(originAllowed(new Request("https://shop.test/api/checkout", {
      method: "POST", headers: { origin: "https://evil.test", host: "shop.test" },
    }))).toBe(false);
  });
});

describe("env strength (M8/O5)", () => {
  const good = {
    NODE_ENV: "production",
    DATABASE_URL: "mysql://u:p@localhost:3306/store",
    BETTER_AUTH_SECRET: "a".repeat(40), APP_SECRET: "b".repeat(40), CRON_SECRET: "c".repeat(40),
    BETTER_AUTH_URL: "https://shop.test", NEXT_PUBLIC_SITE_URL: "https://shop.test",
    TRUST_PROXY: "true",
  };
  it("accepts a strong production env", () => {
    expect(checkEnv(env(good)).errors).toEqual([]);
  });
  it("rejects short/duplicate secrets, http auth URL, private outbound, bad booleans", () => {
    const { errors } = checkEnv(env({
      ...good, CRON_SECRET: "x", APP_SECRET: "a".repeat(40),
      BETTER_AUTH_URL: "http://shop.test", ALLOW_PRIVATE_OUTBOUND: "true", TRUST_PROXY: "yes",
    }));
    expect(errors.join(" ")).toMatch(/CRON_SECRET is too short/);
    expect(errors.join(" ")).toMatch(/must be different/);
    expect(errors.join(" ")).toMatch(/https/);
    expect(errors.join(" ")).toMatch(/ALLOW_PRIVATE_OUTBOUND/);
    expect(errors.join(" ")).toMatch(/TRUST_PROXY must be exactly/);
  });
  it("warns on remote DB without TLS and localhost public URL", () => {
    const { warnings } = checkEnv(env({
      ...good, DATABASE_URL: "mysql://u:p@db.example.com:3306/store",
      NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
    }));
    expect(warnings.join(" ")).toMatch(/without TLS/);
    expect(warnings.join(" ")).toMatch(/localhost/);
  });
});

describe("role/PII + input validation (M7/m1/m11)", () => {
  it("masks staff-scope phone numbers", () => {
    expect(maskPhone("01712345678")).toBe("0171••••78");
    expect(maskPhone("123")).toBe("••••");
  });
  it("validates pixel IDs", () => {
    expect(validPixelId("1234567890")).toBe(true);
    expect(validPixelId("G-ABC123")).toBe(true);
    expect(validPixelId("x');alert(1);//")).toBe(false);
    expect(validPixelId("")).toBe(true);
  });
  it("allowlists content links and image URLs", () => {
    expect(sanitizeContentLink("/shop?sale=1")).toBe("/shop?sale=1");
    expect(sanitizeContentLink("https://example.com/x")).toBe("https://example.com/x");
    expect(sanitizeContentLink("javascript:alert(1)")).toBeNull();
    expect(sanitizeContentLink("//evil.test")).toBeNull();
    expect(sanitizeContentLink("data:text/html,x")).toBeNull();
    expect(sanitizeImageUrl("/uploads/a.jpg")).toBe("/uploads/a.jpg");
    expect(sanitizeImageUrl("https://cdn.example.com/a.jpg")).toBe("https://cdn.example.com/a.jpg");
    expect(sanitizeImageUrl("http://cdn.example.com/a.jpg")).toBe("");
    expect(sanitizeImageUrl("data:image/png;base64,x")).toBe("");
  });
  it("CSV guard covers leading-space formula injection", () => {
    expect(toCsv([{ a: "  =SUM(A1)" }])).toContain("'  =SUM(A1)");
    expect(toCsv([{ a: "\t@cmd" }])).toContain("'");
  });
  it("invalid sort/page params fall back safely", () => {
    expect(safePage(Number.NaN)).toBe(1);
    expect(safePage(-3)).toBe(1);
    expect(safePage(2.9)).toBe(2);
    expect(safePerPage(Number.NaN)).toBe(24);
    expect(safePerPage(10000)).toBe(60);
  });
});

describe("storage hardening (M8/m11/O4)", () => {
  it("R2 requires https endpoint + public URL and full config", () => {
    const base = { driver: "r2" as const, bucket: "b", accessKeyId: "k", secretAccessKeyEnc: "s" };
    expect(r2ConfigError({ ...base, endpoint: "http://r2.example.com", publicUrl: "https://cdn.example.com" }))
      .toMatch(/https/);
    expect(r2ConfigError({ ...base, endpoint: "https://r2.example.com" })).toMatch(/public URL/);
    expect(r2ConfigError({ ...base, endpoint: "https://r2.example.com", publicUrl: "https://cdn.example.com" }))
      .toBeNull();
    expect(r2ConfigError({ driver: "local" })).toBeNull();
  });
  it("parses PNG/GIF dimensions from headers", () => {
    const png = Buffer.alloc(24);
    png.writeUInt32BE(4000, 16); png.writeUInt32BE(3000, 20);
    expect(imageDimensions(png, "png")).toEqual({ width: 4000, height: 3000 });
    const gif = Buffer.alloc(10);
    gif.writeUInt16LE(800, 6); gif.writeUInt16LE(600, 8);
    expect(imageDimensions(gif, "gif")).toEqual({ width: 800, height: 600 });
  });
});
