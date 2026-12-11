import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_SHIPPING, resolveStoredShippingConfig, withDeliveryZoneOptions,
} from "@/commerce/shipping";
import { settlePaymentDecision } from "@/commerce/order-status";
import { checkOrderLookupLimit } from "@/server/orders/order-lookup-limit";

const src = (p: string) => readFileSync(p, "utf8");

describe("H1: legacy GET order links share the POST rate limit", () => {
  it("limiter allows 10/min per IP then blocks (phone-guessing oracle closed)", async () => {
    const saved = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL; // in-memory fallback bucket
    try {
      const ip = `203.0.113.${Math.floor(Math.random() * 200) + 1}`;
      const phone = `017${String(Math.floor(Math.random() * 90_000_000) + 10_000_000)}`;
      for (let i = 0; i < 10; i++)
        expect(await checkOrderLookupLimit(ip, phone)).toBe(true);
      expect(await checkOrderLookupLimit(ip, phone)).toBe(false);
    } finally {
      if (saved) process.env.DATABASE_URL = saved;
    }
  });
  it("both legacy pages check the limit before getOrder; POST uses the same helper", () => {
    for (const page of [
      "src/app/(storefront)/orders/page.tsx",
      "src/app/(storefront)/order/[number]/page.tsx",
    ]) {
      const s = src(page);
      expect(s).toContain("checkOrderLookupLimit");
      expect(s.indexOf("checkOrderLookupLimit")).toBeLessThan(s.indexOf("await getOrder"));
    }
    expect(src("src/app/api/order-access/route.ts")).toContain("checkOrderLookupLimit");
    const helper = src("src/server/orders/order-lookup-limit.ts");
    expect(helper).toContain('rateLimitDb("order-lookup", ip, 10, 60_000)');
    expect(helper).toContain('rateLimitDb("order-lookup-phone", normalizePhone(phone), 10, 600_000)');
  });
});

describe("H2: manual gateway save/delete require step-up", () => {
  it("both actions verifyStepUp before mutating, UI carries StepUpField", () => {
    const actions = src("src/server/admin/actions.ts");
    for (const name of ["saveManualGateway", "deleteManualGateway"]) {
      const body = actions.slice(actions.indexOf(`export async function ${name}`));
      const next = body.indexOf("\nexport async function", 10);
      const fn = next === -1 ? body : body.slice(0, next);
      expect(fn).toContain("verifyStepUp(actorOf(actor)");
      expect(fn.indexOf("verifyStepUp")).toBeLessThan(
        Math.min(
          ...["db.update", "db.insert", "getDb().delete"]
            .map((m) => fn.indexOf(m)).filter((i) => i >= 0),
        ),
      );
    }
    const page = src("src/app/admin/(panel)/settings/page.tsx");
    const gateway = page.slice(page.indexOf('tab === "payment"'));
    expect(gateway).toContain("<StepUpField />"); // delete form
    expect(page.slice(page.indexOf("function GatewayFields"))).toContain("<StepUpField />");
  });
});

describe("H3: password reset revokes sessions", () => {
  it("revokeSessionsOnPasswordReset on; email verification not forced", () => {
    const auth = src("src/server/auth/auth.ts");
    expect(auth).toContain("revokeSessionsOnPasswordReset: true");
    expect(auth).not.toContain("requireEmailVerification: true");
  });
});

describe("Commerce 1: bridge status push is EcoMate-authoritative", () => {
  it("handler passes allowUnpaidManual for bridge caller", () => {
    const handler = src("src/bridge/handler.ts");
    const push = handler.slice(handler.indexOf('r[2] === "status"'));
    expect(push.slice(0, push.indexOf('r[2] === "payment"'))).toContain("allowUnpaidManual: true");
  });
});

describe("Commerce 2: empty delivery options never stored / no silent repricing", () => {
  const optionsMode = { ...DEFAULT_SHIPPING, mode: "options" as const, defaultCharge: 9900 };
  it("no zones left in options mode: clear error, merchant config kept", () => {
    const r = withDeliveryZoneOptions(optionsMode, []);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/previous delivery options were kept/);
  });
  it("no zones left in auto-district mode: previous options kept, no error", () => {
    const r = withDeliveryZoneOptions(DEFAULT_SHIPPING, []);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.config.options).toEqual(DEFAULT_SHIPPING.options);
  });
  it("real zones merge and validate", () => {
    const r = withDeliveryZoneOptions(optionsMode, [
      { id: "z1", label: "Inside Dhaka", charge: 7000 },
    ]);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.config.options).toHaveLength(1);
      expect(r.config.defaultCharge).toBe(9900);
    }
  });
  it("legacy stored options: [] keeps merchant charges at load", () => {
    const stored = {
      ...DEFAULT_SHIPPING, mode: "options", options: [],
      districtCharges: { Dhaka: 4500 }, defaultCharge: 9900, freeDeliveryMin: 0,
    };
    const resolved = resolveStoredShippingConfig(stored);
    expect(resolved.districtCharges).toEqual({ Dhaka: 4500 });
    expect(resolved.defaultCharge).toBe(9900);
    expect(resolved.options.length).toBeGreaterThan(0);
    expect(resolved).not.toEqual(DEFAULT_SHIPPING);
  });
  it("write paths refuse empty options instead of storing them", () => {
    const actions = src("src/server/admin/actions.ts");
    expect(actions).toContain("withDeliveryZoneOptions(prev, zones.map(zoneOption))");
    expect(actions).not.toContain("options: zones.map(zoneOption) })");
    expect(actions).toContain("last delivery zone");
  });
});

describe("Commerce 3: settleOrderPayment status guard", () => {
  it("cancelled/returned/refunded COD can never settle to paid", () => {
    for (const status of ["cancelled", "returned", "refunded"])
      expect(settlePaymentDecision(status, "cod", "unpaid", "paid")).toBeNull();
    expect(settlePaymentDecision("delivered", "cod", "unpaid", "paid")).toBe("paid");
    expect(settlePaymentDecision("pending", "manual", "unpaid", "paid")).toBeNull();
    expect(settlePaymentDecision("delivered", "cod", "paid", "paid")).toBeNull();
  });
  it("refund_due close-out still settles on cancelled orders", () => {
    expect(settlePaymentDecision("cancelled", "manual", "refund_due", "refunded")).toBe("refunded");
    expect(settlePaymentDecision("cancelled", "manual", "paid", "refunded")).toBeNull();
    expect(settlePaymentDecision("delivered", "cod", "unpaid", "bogus")).toBeNull();
  });
  it("action writes conditionally on the checked state", () => {
    const actions = src("src/server/admin/actions.ts");
    const fn = actions.slice(actions.indexOf("export async function settleOrderPayment"));
    const body = fn.slice(0, fn.indexOf("\n/* ----------", 10));
    expect(body).toContain("settlePaymentDecision(o!.status");
    expect(body).toContain("eq(t.orders.paymentStatus, o!.paymentStatus)");
    expect(body).toContain("eq(t.orders.status, o!.status)");
    expect(body).toContain("affectedRows");
  });
});
