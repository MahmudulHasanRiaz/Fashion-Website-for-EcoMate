import { describe, expect, it, vi, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { isRetryableDbError } from "@/server/orders/place-order";

describe("checkout DB contention retry", () => {
  it("classifies deadlock and lock-wait timeout as retryable", () => {
    expect(isRetryableDbError(Object.assign(new Error("Deadlock found"), { code: "ER_LOCK_DEADLOCK" }))).toBe(true);
    expect(isRetryableDbError(Object.assign(new Error("Lock wait timeout exceeded"), { errno: 1205 }))).toBe(true);
    expect(isRetryableDbError(new Error("Unknown column 'x'"))).toBe(false);
    expect(isRetryableDbError(null)).toBe(false);
  });
});

describe("scroll lock", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("nested holders unlock only after the last release, any order", async () => {
    const body = { style: { overflow: "" } };
    vi.stubGlobal("document", { body });
    const { acquireScrollLock, scrollLockHolders } = await import("@/lib/scroll-lock");
    const releaseMenu = acquireScrollLock();
    const releaseDrawer = acquireScrollLock();
    expect(body.style.overflow).toBe("hidden");
    releaseMenu(); // out-of-order close: drawer still open
    expect(body.style.overflow).toBe("hidden");
    expect(scrollLockHolders()).toBe(1);
    releaseDrawer();
    expect(body.style.overflow).toBe("");
    releaseDrawer(); // double release is a no-op
    expect(scrollLockHolders()).toBe(0);
  });
});

describe("horizontal rails keep vertical scrolling", () => {
  it("no rail uses touch-pan-x alone (it disables vertical gestures)", () => {
    for (const f of [
      "src/app/(storefront)/page.tsx",
      "src/components/storefront/ShopFilters.tsx",
      "src/components/storefront/HeroCarousel.tsx",
      "src/components/storefront/ProductRail.tsx",
    ]) {
      const src = readFileSync(f, "utf8");
      expect(src, f).not.toContain("touch-pan-x");
      expect(src, f).toContain("pan-x_pan-y");
    }
  });
});
