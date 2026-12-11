import { describe, expect, it, vi } from "vitest";
import { runConnectionTest } from "@/bridge/connection-test";
import { scrubSecretText } from "@/bridge/crypto";
import type { BridgeConfig } from "@/bridge/config";

const config: BridgeConfig = {
  storeId: "bridge-store-test", bridgeKey: "k".repeat(43), webhookSecret: "s".repeat(43),
  webhookUrl: "https://api.ecomate.example/api/webhooks/stores/custom/abc",
  webhookTopics: ["order.created"], ecomateApiBase: "https://api.ecomate.example",
  storeKey: "store-uuid", connectedAt: "2026-12-11T00:00:00.000Z",
};
const okFetch = vi.fn(async () => new Response(JSON.stringify({ blocked: false }), { status: 200 })) as unknown as typeof fetch;
const allowUrl = async () => undefined;

describe("runConnectionTest", () => {
  it("all checks pass when connected and EcoMate answers", async () => {
    const r = await runConnectionTest({ config, lastOkLogAt: "2026-12-11T01:00:00.000Z", fetchFn: okFetch, assertUrl: allowUrl });
    expect(r.ok).toBe(true);
    expect(r.checks).toHaveLength(4);
    expect(r.checks.every((c) => c.ok)).toBe(true);
    // signed request goes only to the configured base, secret never in URL
    const url = String((okFetch as unknown as ReturnType<typeof vi.fn>).mock.calls.at(-1)?.[0]);
    expect(url.startsWith("https://api.ecomate.example/api/store-bridge/v1/contact-check")).toBe(true);
    expect(url).not.toContain(config.webhookSecret);
    expect(url).not.toContain(config.bridgeKey);
  });

  it("no config: keys/webhook/api fail with plain reasons, no fetch", async () => {
    const fetchFn = vi.fn() as unknown as typeof fetch;
    const r = await runConnectionTest({ config: null, lastOkLogAt: null, fetchFn, assertUrl: allowUrl });
    expect(r.ok).toBe(false);
    expect(r.checks.map((c) => c.ok)).toEqual([false, false, false, false]);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("401 from EcoMate = store key / secret mismatch reason", async () => {
    const fetchFn = (async () => new Response("no", { status: 401 })) as typeof fetch;
    const r = await runConnectionTest({ config, lastOkLogAt: null, fetchFn, assertUrl: allowUrl });
    const api = r.checks.find((c) => c.id === "api")!;
    expect(api.ok).toBe(false);
    expect(api.detail).toContain("store key");
  });

  it("http API base in production is refused before any request", async () => {
    const fetchFn = vi.fn() as unknown as typeof fetch;
    const r = await runConnectionTest({
      config: { ...config, ecomateApiBase: "http://api.ecomate.example" },
      lastOkLogAt: null, fetchFn, assertUrl: allowUrl,
    });
    const api = r.checks.find((c) => c.id === "api")!;
    expect(api.ok).toBe(false);
    expect(api.detail).toContain("https");
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("SSRF guard rejection fails gracefully without leaking secret", async () => {
    const fetchFn = vi.fn() as unknown as typeof fetch;
    const r = await runConnectionTest({
      config, lastOkLogAt: null, fetchFn,
      assertUrl: async () => { throw new Error("private address blocked"); },
    });
    const api = r.checks.find((c) => c.id === "api")!;
    expect(api.ok).toBe(false);
    expect(JSON.stringify(r)).not.toContain(config.webhookSecret);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("network error fails gracefully", async () => {
    const fetchFn = (async () => { throw new Error("fetch failed"); }) as typeof fetch;
    const r = await runConnectionTest({ config, lastOkLogAt: null, fetchFn, assertUrl: allowUrl });
    expect(r.checks.find((c) => c.id === "api")!.ok).toBe(false);
  });
});

describe("scrubSecretText", () => {
  it("redacts bearer tokens, signatures and long token-like strings", () => {
    const secret = "a".repeat(43);
    const out = scrubSecretText(`Bearer ${secret} https://x.test/cb?signature=${secret}&a=1 detail ${secret}`);
    expect(out).not.toContain(secret);
    expect(out).toContain("[redacted]");
  });
  it("keeps normal log detail readable", () => {
    expect(scrubSecretText("order.created FS-ABC123")).toBe("order.created FS-ABC123");
    expect(scrubSecretText("bridgeKey:reveal")).toBe("bridgeKey:reveal");
  });
});
