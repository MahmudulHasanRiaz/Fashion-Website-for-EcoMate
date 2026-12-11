import { createCipheriv, createHash, randomBytes } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { assertPublicHost, assertPublicUrl, isNonPublicIp } from "@/server/ssrf";
import { decryptSecret, encryptSecret, isLegacySecret } from "@/lib/crypto";
import { clientIp } from "@/server/rate-limit";

afterEach(() => vi.unstubAllEnvs());

describe("SSRF guard: isNonPublicIp", () => {
  it("blocks private/loopback/link-local/metadata/CGNAT/reserved IPv4", () => {
    for (const ip of [
      "127.0.0.1", "10.0.0.5", "172.16.1.1", "172.31.255.1", "192.168.1.1",
      "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255",
      "198.18.0.1", "192.0.2.1",
    ]) expect(isNonPublicIp(ip), ip).toBe(true);
  });
  it("allows public IPv4", () => {
    for (const ip of ["8.8.8.8", "1.1.1.1", "172.32.0.1", "100.128.0.1", "203.0.114.1"])
      expect(isNonPublicIp(ip), ip).toBe(false);
  });
  it("blocks IPv6 loopback/ULA/link-local/mapped-private, allows public", () => {
    for (const ip of ["::1", "::", "fe80::1", "fd00::1", "fc00::1", "ff02::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1"])
      expect(isNonPublicIp(ip), ip).toBe(true);
    expect(isNonPublicIp("2606:4700:4700::1111")).toBe(false);
    expect(isNonPublicIp("::ffff:8.8.8.8")).toBe(false);
  });
});

describe("SSRF guard: assertPublicUrl/Host", () => {
  it("rejects literal private IPs and localhost names without DNS", async () => {
    await expect(assertPublicUrl("https://127.0.0.1/hook")).rejects.toThrow(/non-public/);
    await expect(assertPublicUrl("https://169.254.169.254/latest/meta-data")).rejects.toThrow(/non-public/);
    await expect(assertPublicUrl("https://[::1]/hook")).rejects.toThrow(/non-public/);
    await expect(assertPublicHost("localhost")).rejects.toThrow(/Blocked/);
    await expect(assertPublicHost("db.internal")).rejects.toThrow(/Blocked/);
    await expect(assertPublicUrl("ftp://8.8.8.8/x")).rejects.toThrow(/scheme/);
  });
  it("accepts literal public IPs", async () => {
    await expect(assertPublicUrl("https://8.8.8.8/hook")).resolves.toBeInstanceOf(URL);
  });
  it("ALLOW_PRIVATE_OUTBOUND=true overrides for local dev", async () => {
    vi.stubEnv("ALLOW_PRIVATE_OUTBOUND", "true");
    await expect(assertPublicUrl("http://127.0.0.1:4000/hook")).resolves.toBeInstanceOf(URL);
    await expect(assertPublicHost("localhost")).resolves.toBeUndefined();
  });
});

describe("secret encryption HKDF v2 + legacy v1", () => {
  it("round-trips v2 and rejects tampering", () => {
    vi.stubEnv("APP_SECRET", "test-app-secret-0123456789");
    const stored = encryptSecret("r2-secret-key");
    expect(stored.startsWith("v2.")).toBe(true);
    expect(isLegacySecret(stored)).toBe(false);
    expect(decryptSecret(stored)).toBe("r2-secret-key");
    const parts = stored.split(".");
    parts[3] = Buffer.from("tampered!!").toString("base64url");
    expect(() => decryptSecret(parts.join("."))).toThrow();
  });
  it("still decrypts legacy v1 (SHA-256 derived) values", () => {
    vi.stubEnv("APP_SECRET", "test-app-secret-0123456789");
    const key = createHash("sha256").update("test-app-secret-0123456789").digest();
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    const enc = Buffer.concat([cipher.update("old-smtp-pass", "utf8"), cipher.final()]);
    const legacy = ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), enc.toString("base64url")].join(".");
    expect(isLegacySecret(legacy)).toBe(true);
    expect(decryptSecret(legacy)).toBe("old-smtp-pass");
  });
});

describe("clientIp TRUST_PROXY", () => {
  const req = () => new Request("http://x/", { headers: { "x-forwarded-for": "203.0.113.9, 10.0.0.1" } });
  it("ignores X-Forwarded-For by default (spoofable)", () => {
    vi.stubEnv("TRUST_PROXY", "");
    expect(clientIp(req())).toBeNull();
  });
  it("honours the trusted (last) XFF hop only with TRUST_PROXY=true", () => {
    vi.stubEnv("TRUST_PROXY", "true");
    // XFF "203.0.113.9, 10.0.0.1": first entry is client-controlled;
    // the proxy-appended last entry is the trusted hop (audit M2).
    expect(clientIp(req())).toBe("10.0.0.1");
  });
});
