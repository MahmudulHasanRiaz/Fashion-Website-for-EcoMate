import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { expandIpv6, isNonPublicIp } from "@/server/ssrf";
import { BACKOFF_SEC, OUTBOX_MAX_ATTEMPTS, backoffSec, isStaleSending } from "@/bridge/outbound";
import {
  GA4_EVENT_NAMES, isPurchaseEligible, pickAttribution, purchaseEventId,
} from "@/bridge/tracking";
import { createOrderAccessToken, verifyOrderAccessToken } from "@/server/orders/order-access";
import { buildAuthEmail } from "@/server/mail";

afterEach(() => vi.unstubAllEnvs());

describe("SSRF mapped-IPv6 hex bypass (B2)", () => {
  it("blocks URL-normalised hex mapped forms", () => {
    for (const ip of [
      "::ffff:7f00:1",        // 127.0.0.1
      "::ffff:a9fe:a9fe",     // 169.254.169.254 metadata
      "::ffff:0a00:1",        // 10.0.0.1
      "0:0:0:0:0:ffff:7f00:1",
      "::7f00:1",             // IPv4-compatible ::/96
      "::a9fe:a9fe",
      "64:ff9b::a9fe:a9fe",   // NAT64
      "2002:7f00:1::",        // 6to4 embedding loopback
      "2002:a9fe:a9fe::",     // 6to4 embedding metadata
      "2001:0:4136:e378:8000:63bf:3fff:fdd2", // Teredo
      "2001:db8::1", "100::1", "fe80::1", "fd00::1",
    ]) expect(isNonPublicIp(ip), ip).toBe(true);
  });
  it("allows public mapped/6to4 forms", () => {
    expect(isNonPublicIp("::ffff:808:808")).toBe(false); // 8.8.8.8
    expect(isNonPublicIp("2002:808:808::")).toBe(false);
    expect(isNonPublicIp("2606:4700:4700::1111")).toBe(false);
  });
  it("expandIpv6 handles :: and embedded v4", () => {
    expect(expandIpv6("::ffff:127.0.0.1")).toEqual([0, 0, 0, 0, 0, 0xffff, 0x7f00, 1]);
    expect(expandIpv6("::1")).toEqual([0, 0, 0, 0, 0, 0, 0, 1]);
    expect(expandIpv6("not-an-ip")).toBeNull();
  });
});

describe("Outbox reclaim + backoff (O1/B-10)", () => {
  it("retry horizon spans more than a day", () => {
    const horizon = BACKOFF_SEC.reduce((a, b) => a + b, 0);
    expect(horizon).toBeGreaterThan(24 * 3600);
    expect(OUTBOX_MAX_ATTEMPTS).toBe(BACKOFF_SEC.length + 1);
    expect(backoffSec(1)).toBe(30);
    expect(backoffSec(99)).toBe(BACKOFF_SEC[BACKOFF_SEC.length - 1]);
  });
  it("stale sending lease detection", () => {
    const now = Date.now();
    expect(isStaleSending(new Date(now - 6 * 60_000), now)).toBe(true);
    expect(isStaleSending(new Date(now - 60_000), now)).toBe(false);
    expect(isStaleSending("garbage", now)).toBe(false);
  });
});

describe("Tracking (T1/T2/T8/T9)", () => {
  it("GA4 standard event names", () => {
    expect(GA4_EVENT_NAMES).toEqual({
      PageView: "page_view", ViewContent: "view_item", AddToCart: "add_to_cart",
      InitiateCheckout: "begin_checkout", Purchase: "purchase", Search: "search",
    });
  });
  it("Purchase deterministic id + eligible statuses only", () => {
    expect(purchaseEventId("FS-ABC")).toBe("purchase-FS-ABC");
    for (const s of ["pending", "confirmed", "shipped", "delivered"])
      expect(isPurchaseEligible(s), s).toBe(true);
    for (const s of ["cancelled", "returned", "refunded"])
      expect(isPurchaseEligible(s), s).toBe(false);
  });
  it("attribution allowlist incl fbclid/utm_term/utm_content, capped", () => {
    const out = pickAttribution({
      fbclid: "x", utm_term: "t", utm_content: "c", evil: "no",
      utm_source: "s".repeat(600),
    } as Record<string, string>);
    expect(out.fbclid).toBe("x");
    expect(out.utm_term).toBe("t");
    expect(out.utm_content).toBe("c");
    expect(out).not.toHaveProperty("evil");
    expect(out.utm_source!.length).toBe(512);
  });
});

describe("Order access token (phone out of URL)", () => {
  it("verifies only the right number+phone, opaque", () => {
    vi.stubEnv("APP_SECRET", "test-secret-for-order-token-0123456789");
    const token = createOrderAccessToken("FS-ABC123", "01712345678");
    expect(token).not.toContain("01712345678");
    expect(verifyOrderAccessToken("FS-ABC123", "+8801712345678", token)).toBe(true);
    expect(verifyOrderAccessToken("FS-ABC123", "01812345678", token)).toBe(false);
    expect(verifyOrderAccessToken("FS-XYZ999", "01712345678", token)).toBe(false);
    expect(verifyOrderAccessToken("FS-ABC123", "01712345678", "forged")).toBe(false);
    expect(verifyOrderAccessToken("FS-ABC123", "01712345678", null)).toBe(false);
  });
});

describe("Auth email templates (M1)", () => {
  it("branded reset + verify, escaped", () => {
    const reset = buildAuthEmail({ storeName: "My <Store>", kind: "reset", name: "A", url: "https://x/reset?t=1" });
    expect(reset.subject).toContain("Reset your password");
    expect(reset.text).toContain("https://x/reset?t=1");
    expect(reset.text).toContain("valid for 1 hour");
    expect(reset.html).toContain("My &lt;Store&gt;");
    expect(reset.html).not.toContain("<Store>");
    const verify = buildAuthEmail({ storeName: "S", kind: "verify", url: "https://x/v" });
    expect(verify.subject).toContain("Verify your email");
  });
});

describe("utf8mb4 migration (D1)", () => {
  it("converts every schema table", () => {
    const sql = readFileSync(
      path.join(process.cwd(), "src/server/db/migrations/0006_utf8mb4.sql"), "utf8");
    const schema = readFileSync(
      path.join(process.cwd(), "src/server/db/schema.ts"), "utf8");
    // Tables created after 0006 pin utf8mb4 in their own migration
    // (admin_audit_log in 0008, media_assets in 0009) instead of the 0006 CONVERT list.
    const tables = [...schema.matchAll(/mysqlTable\("([a-z_]+)"/g)].map((m) => m[1])
      .filter((t) => t !== "admin_audit_log" && t !== "media_assets" && t !== "order_number_counters");
    expect(tables.length).toBeGreaterThan(25);
    for (const t of tables)
      expect(sql, t).toContain(
        `ALTER TABLE \`${t}\` ENGINE=InnoDB, CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
    const journal = JSON.parse(readFileSync(
      path.join(process.cwd(), "src/server/db/migrations/meta/_journal.json"), "utf8"));
    expect(journal.entries.map((e: { tag: string }) => e.tag)).toContain("0006_utf8mb4");
    // New tables after 0006 must pin utf8mb4 in their own CREATE TABLE.
    for (const f of ["0008_phase3-audit.sql", "0009_media-library.sql", "0016_order-number-counters.sql"]) {
      const own = readFileSync(path.join(process.cwd(), "src/server/db/migrations", f), "utf8");
      expect(own, f).toContain("DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    }
  });
});
