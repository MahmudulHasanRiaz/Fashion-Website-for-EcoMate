import { describe, expect, it } from "vitest";
import { manifest } from "@/bridge/config";
import {
  ORDER_STATUS_UPDATE_TARGETS, WEBHOOK_TOPICS, sanitizeCourier, sanitizeStatusNote,
  validateReviewInput, shouldEnqueueBridgeWebhook, checkoutLeadShape, reviewShape,
} from "@/bridge/extensions";

describe("manifest extensions", () => {
  it("declares widened status targets + lead/review topics", () => {
    const m = manifest("bridge-store-x", "Shop");
    expect(m.capabilities.orderStatusUpdateTargets).toEqual([
      "cancelled", "completed", "on-hold", "confirmed", "processing",
      "shipped", "delivered", "returned", "refunded",
    ]);
    expect(m.webhookTopics).toContain("checkout.lead");
    expect(m.webhookTopics).toContain("review.created");
    expect(m.webhookTopics).toContain("order.created");
    expect(ORDER_STATUS_UPDATE_TARGETS).toHaveLength(9);
    expect(WEBHOOK_TOPICS).toHaveLength(5);
  });
});

describe("courier sanitize", () => {
  it("keeps https tracking url, drops http/javascript/garbage", () => {
    expect(sanitizeCourier({ name: "Steadfast", tracking_id: "SF1", tracking_url: "https://steadfast.com.bd/t/SF1" }))
      .toEqual({ name: "Steadfast", trackingId: "SF1", trackingUrl: "https://steadfast.com.bd/t/SF1" });
    expect(sanitizeCourier({ tracking_url: "http://evil.example" }).trackingUrl).toBeNull();
    expect(sanitizeCourier({ tracking_url: "javascript:alert(1)" }).trackingUrl).toBeNull();
    expect(sanitizeCourier(null)).toEqual({ name: null, trackingId: null, trackingUrl: null });
    expect(sanitizeCourier({ name: "x".repeat(300) }).name).toHaveLength(128);
  });
  it("note capped at 500", () => {
    expect(sanitizeStatusNote("y".repeat(900))).toHaveLength(500);
    expect(sanitizeStatusNote("  ")).toBeNull();
  });
});

describe("review input validation", () => {
  const good = { id: "r1", product_sku: "SKU-1", author_name: "Ayesha", rating: 5, title: "Great", body: "Loved it", status: "approved" };
  it("accepts valid, defaults status pending", () => {
    const v = validateReviewInput(good);
    expect(v.ok).toBe(true);
    if (v.ok) expect(v.value.status).toBe("approved");
    const d = validateReviewInput({ ...good, status: undefined });
    expect(d.ok && d.value.status).toBe("pending");
  });
  it("rejects bad rating/status/missing fields", () => {
    expect(validateReviewInput({ ...good, rating: 6 }).ok).toBe(false);
    expect(validateReviewInput({ ...good, rating: 2.5 }).ok).toBe(false);
    expect(validateReviewInput({ ...good, status: "published" }).ok).toBe(false);
    expect(validateReviewInput({ ...good, product_sku: "" }).ok).toBe(false);
    expect(validateReviewInput({ ...good, body: "" }).ok).toBe(false);
  });
});

describe("outbound gating + shapes", () => {
  it("enqueue only when webhook registered over https", () => {
    expect(shouldEnqueueBridgeWebhook("https://api.ecomate.bd/hook")).toBe(true);
    expect(shouldEnqueueBridgeWebhook("")).toBe(false);
    expect(shouldEnqueueBridgeWebhook(null)).toBe(false);
    expect(shouldEnqueueBridgeWebhook("http://insecure.example")).toBe(false);
  });
  it("lead shape: decimal strings, attribution passthrough", () => {
    const s = checkoutLeadShape({
      id: "lead-1", name: "Rahim", phone: "+8801712345678", email: null,
      items: [{ sku: "SKU-1", quantity: 2, pricePoisha: 25000 }],
      subtotal: 50000, attribution: { fbp: "fb.1" }, created_at: "2026-12-11T00:00:00Z",
    });
    expect(s).toMatchObject({ id: "lead-1", subtotal: "500.00", attribution: { fbp: "fb.1" } });
    expect((s.items as { price: string }[])[0]!.price).toBe("250.00");
  });
  it("review shape carries no phone", () => {
    const s = reviewShape(
      { id: "local-1", external_id: null, author_name: "Ayesha", phone: "+8801", rating: 4, title: null, body: "Good", status: "pending" },
      "SKU-1",
    );
    expect(s).toEqual({ id: "local-1", product_sku: "SKU-1", author_name: "Ayesha", rating: 4, title: null, body: "Good", status: "pending" });
    expect(JSON.stringify(s)).not.toContain("+8801");
  });
});
