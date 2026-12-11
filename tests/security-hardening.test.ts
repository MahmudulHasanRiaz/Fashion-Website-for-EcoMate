import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { imageDimensions } from "@/server/storage";
import {
  escapeLikePattern, sanitizeTrackingIds, validTrackingId,
} from "@/lib/validate";
import { isBridgeRoute } from "@/bridge/handler";
import { sessionIsFresh, STEP_UP_FRESH_MS } from "@/server/admin/step-up";
import { RETENTION_DAYS } from "@/server/retention";

const src = (p: string) => readFileSync(p, "utf8");

/** Build a minimal AVIF: ftyp + meta(FullBox) > iprp > ipco > ispe. */
function avif(width: number, height: number): Buffer {
  const box = (type: string, payload: Buffer) => {
    const b = Buffer.alloc(8 + payload.length);
    b.writeUInt32BE(b.length, 0); b.write(type, 4, "ascii");
    payload.copy(b, 8); return b;
  };
  const ispePayload = Buffer.alloc(12);
  ispePayload.writeUInt32BE(width, 4); ispePayload.writeUInt32BE(height, 8);
  const ipco = box("ipco", box("ispe", ispePayload));
  const iprp = box("iprp", ipco);
  const meta = box("meta", Buffer.concat([Buffer.alloc(4), iprp]));
  const ftyp = box("ftyp", Buffer.from("avif0000avif", "ascii"));
  return Buffer.concat([ftyp, meta]);
}

describe("AVIF dimension validation", () => {
  it("parses ispe dimensions through the box tree", () => {
    expect(imageDimensions(avif(1200, 900), "avif")).toEqual({ width: 1200, height: 900 });
    expect(imageDimensions(avif(20000, 20000), "avif")).toEqual({ width: 20000, height: 20000 });
  });
  it("returns null (=> upload rejected) without a real ispe box", () => {
    const ftypOnly = avif(10, 10).subarray(0, 20);
    expect(imageDimensions(Buffer.from(ftypOnly), "avif")).toBeNull();
    expect(imageDimensions(Buffer.alloc(64), "avif")).toBeNull();
    // A planted 'ispe' string inside a non-container box is not honoured.
    const mdat = Buffer.alloc(64);
    mdat.writeUInt32BE(64, 0); mdat.write("mdat", 4, "ascii");
    mdat.writeUInt32BE(20, 8); mdat.write("ispe", 12, "ascii");
    mdat.writeUInt32BE(100, 20); mdat.writeUInt32BE(100, 24);
    expect(imageDimensions(mdat, "avif")).toBeNull();
  });
});

describe("tracking ID format validation", () => {
  it("enforces per-platform formats", () => {
    expect(validTrackingId("metaPixelId", "123456789012345")).toBe(true);
    expect(validTrackingId("metaPixelId", "G-ABC123")).toBe(false);
    expect(validTrackingId("metaPixelId", "12345');alert(1);//")).toBe(false);
    expect(validTrackingId("ga4Id", "G-ABC123XYZ9")).toBe(true);
    expect(validTrackingId("ga4Id", "UA-123456-1")).toBe(false);
    expect(validTrackingId("tiktokPixelId", "CABC123DEF456GHI7890")).toBe(true);
    expect(validTrackingId("tiktokPixelId", "x');alert(1)")).toBe(false);
    expect(validTrackingId("metaPixelId", "")).toBe(true);
  });
  it("strips bad stored values at load", () => {
    expect(sanitizeTrackingIds({
      metaPixelId: "1234567890", tiktokPixelId: "bad id!", ga4Id: "G-OK1234",
    })).toEqual({ metaPixelId: "1234567890", tiktokPixelId: "", ga4Id: "G-OK1234" });
    expect(sanitizeTrackingIds(null)).toEqual({ metaPixelId: "", tiktokPixelId: "", ga4Id: "" });
    expect(sanitizeTrackingIds({ metaPixelId: 42 })).toEqual(
      { metaPixelId: "", tiktokPixelId: "", ga4Id: "" });
  });
});

describe("LIKE wildcard escape", () => {
  it("escapes %, _ and backslash", () => {
    expect(escapeLikePattern("100%_cotton\\")).toBe("100\\%\\_cotton\\\\");
    expect(escapeLikePattern("plain dress")).toBe("plain dress");
  });
  it("catalogue list search uses the escaped pattern", () => {
    expect(src("src/server/catalog/queries.ts")).toContain("escapeLikePattern(f.q");
  });
});

describe("bridge credential scope + disconnect revocation", () => {
  it("inbound keys are scoped to bridge routes only", () => {
    expect(isBridgeRoute("/bridge/v1/products")).toBe(true);
    expect(isBridgeRoute("/bridge/v1")).toBe(true);
    expect(isBridgeRoute("/.well-known/ecomate-bridge")).toBe(true);
    expect(isBridgeRoute("/api/admin/export")).toBe(false);
    expect(isBridgeRoute("/bridge/v1evil")).toBe(false);
    expect(isBridgeRoute("/admin")).toBe(false);
  });
  it("disconnect rotates both inbound credentials", () => {
    const actions = src("src/server/admin/bridge-actions.ts");
    const disconnect = actions.slice(actions.indexOf("export async function disconnectBridge"));
    expect(disconnect).toContain("bridgeKey: generateBridgeSecret()");
    expect(disconnect).toContain("webhookSecret: generateBridgeSecret()");
    expect(disconnect).toContain('ecomateApiBase: "", storeKey: ""');
  });
});

describe("step-up / fresh-session re-auth", () => {
  it("freshness window is bounded", () => {
    const now = Date.now();
    expect(sessionIsFresh(new Date(now - 60_000), now)).toBe(true);
    expect(sessionIsFresh(new Date(now - STEP_UP_FRESH_MS - 1), now)).toBe(false);
    expect(sessionIsFresh(null, now)).toBe(false);
    expect(sessionIsFresh("not-a-date", now)).toBe(false);
  });
  it("role change, payment verify and test-email are guarded in actions", () => {
    const actions = src("src/server/admin/actions.ts");
    expect(actions).toContain("requireRecentAuth(actor, f)");
    expect(actions).toContain('rateLimitDb("test-email"');
    expect(actions).toContain('rateLimitDb("test-email-to"');
  });
});

describe("DB-backed sensitive rate limits + health + lead TTL", () => {
  it("login/setup/order-access/coupon/contact use rateLimitDb", () => {
    expect(src("src/app/api/auth/[...all]/route.ts")).toContain('rateLimitDb("auth-credential"');
    expect(src("src/app/api/auth/[...all]/route.ts")).toContain('rateLimitDb("auth-signin-account"');
    expect(src("src/app/api/setup/route.ts")).toContain('rateLimitDb("setup"');
    // Order lookup limit lives in the shared helper (POST + legacy GET).
    expect(src("src/app/api/order-access/route.ts")).toContain("checkOrderLookupLimit");
    expect(src("src/server/orders/order-lookup-limit.ts")).toContain('rateLimitDb("order-lookup"');
    expect(src("src/app/api/coupon/route.ts")).toContain('rateLimitDb("coupon"');
    expect(src("src/app/api/contact/route.ts")).toContain('rateLimitDb("contact"');
  });
  it("health detail is staff-only", () => {
    const health = src("src/app/api/health/route.ts");
    expect(health).toContain("isStaff(req)");
    expect(health).toContain('{ status: ok ? "ok" : "degraded" }');
  });
  it("open/synced checkout leads have a PII TTL", () => {
    expect(RETENTION_DAYS.leadsOpen).toBe(30);
    expect(src("src/server/retention.ts")).toContain("status IN ('open','synced')");
  });
});
