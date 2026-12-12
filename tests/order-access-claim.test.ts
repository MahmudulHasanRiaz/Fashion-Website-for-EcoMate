import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  createOrderAccessToken, orderAccessClaimResponse, seeOther,
  verifyOrderAccessToken,
} from "@/server/orders/order-access";

process.env.APP_SECRET = process.env.APP_SECRET ?? "test-secret-at-least-32-chars-long!!";

describe("order-access claim redirect (checkout 500 regression)", () => {
  it("builds a 303 with cookie — Response.redirect headers are immutable", () => {
    const token = createOrderAccessToken("261212-0004", "01712345678");
    const res = orderAccessClaimResponse("261212-0004", token, true);
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/order/261212-0004");
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("oa_261212_0004=");
    expect(cookie).toContain("Path=/order/261212-0004");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(verifyOrderAccessToken("261212-0004", "+8801712345678", token)).toBe(true);
  });
  it("seeOther is a relative 303, never absolute proxy host", () => {
    const res = seeOther("/orders?error=not-found");
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/orders?error=not-found");
  });
  it("no route mutates Response.redirect headers again", () => {
    for (const f of [
      "src/app/api/order-access/claim/route.ts",
      "src/app/api/order-access/route.ts",
    ]) {
      const src = readFileSync(f, "utf8");
      expect(src).not.toContain("Response.redirect(");
      expect(src).not.toContain("headers.append");
    }
  });
  it("checkout full-navigates to claim, account uses plain anchors", () => {
    const checkout = readFileSync("src/components/storefront/CheckoutForm.tsx", "utf8");
    expect(checkout).toContain("window.location.assign(");
    expect(checkout).not.toContain("router.push(");
    const account = readFileSync("src/components/storefront/AccountPanel.tsx", "utf8");
    expect(account).not.toContain("<Link href={`/api/order-access/claim");
  });
});
