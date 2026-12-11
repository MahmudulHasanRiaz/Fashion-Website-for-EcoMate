import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { FONT_OPTIONS, normalizeFont } from "@/theme/fonts";
import { adminButtonClasses, buttonClasses, inputCls } from "@/components/ui/classes";

describe("curated fonts", () => {
  it("maps legacy free-text values to a loaded font id", () => {
    expect(normalizeFont("Inter, system-ui, sans-serif")).toBe("inter");
    expect(normalizeFont("Playfair Display")).toBe("playfair");
    expect(normalizeFont("manrope")).toBe("manrope");
    expect(normalizeFont("Comic Sans MS")).toBe("inter");
    expect(normalizeFont(undefined)).toBe("inter");
    expect(normalizeFont("system")).toBe("system");
  });
  it("every option id has a token stack", () => {
    const tokens = readFileSync("src/theme/tokens.css", "utf8");
    for (const option of FONT_OPTIONS) {
      if (option.value === "inter") continue; // default stack
      expect(tokens).toContain(`data-font="${option.value}"`);
    }
  });
});

describe("design-system primitives", () => {
  it("buttons are 40px mobile / 44px md+ with hover/active/focus/disabled states", () => {
    for (const variant of ["primary", "ghost", "outline", "danger", "accent"] as const) {
      const cls = buttonClasses(variant);
      expect(cls).toContain("min-h-10");
      expect(cls).toContain("md:min-h-11");
      expect(cls).toContain("focus-visible:outline");
      expect(cls).toContain("disabled:");
      expect(cls).toContain("hover:");
    }
    expect(buttonClasses("primary")).toContain("hover:bg-brand-hover");
    expect(buttonClasses("danger")).toContain("bg-danger");
    expect(adminButtonClasses("primary")).toContain("rounded-md");
  });
  it("inputs are 16px, visibly bordered, with focus ring", () => {
    expect(inputCls).toContain("text-base");
    expect(inputCls).toContain("border-border-strong");
    expect(inputCls).toContain("focus:ring-2");
    expect(inputCls).toContain("min-h-10");
    expect(inputCls).toContain("md:min-h-11");
  });
});

describe("tokens", () => {
  const tokens = readFileSync("src/theme/tokens.css", "utf8");
  it("define the full token layer", () => {
    for (const token of [
      "--success", "--danger", "--warning", "--accent-foreground",
      "--brand-hover", "--brand-active", "--ring", "--disabled",
      "--text-display", "--text-h1", "--space-4", "--radius-md",
      "--shadow-md", "--z-dropdown", "--z-drawer", "--z-toast",
      "--motion-base", "color-scheme: light", "color-scheme: dark",
      "prefers-reduced-motion",
    ]) expect(tokens).toContain(token);
  });
  it("dropdown z-index sits above the sticky header", () => {
    const z = (name: string) => Number(new RegExp(`${name}: (\\d+)`).exec(tokens)?.[1]);
    expect(z("--z-dropdown")).toBeGreaterThan(z("--z-sticky"));
    expect(z("--z-dialog")).toBeGreaterThan(z("--z-drawer"));
  });
});

import {
  createMemorySetupLock, decideSetupAccess, withSetupClaim,
} from "@/server/setup/setup-lock";
import { maxBuyQty, variantInStock } from "@/features/catalog/variant-selection";

describe("setup hard lock (no token)", () => {
  it("open before first owner, closed after — owner session included", () => {
    expect(decideSetupAccess({ ownerId: null })).toEqual({ allowed: true, reason: "first-setup" });
    expect(decideSetupAccess({ ownerId: "o1" })).toEqual({ allowed: false, reason: "setup-closed" });
    expect(decideSetupAccess({ ownerId: "o1", sessionUserId: "c1", sessionRole: "customer" }).allowed).toBe(false);
    expect(decideSetupAccess({ ownerId: "o1", sessionUserId: "s1", sessionRole: "staff" }).allowed).toBe(false);
    expect(decideSetupAccess({ ownerId: "o1", sessionUserId: "m1", sessionRole: "manager" }).allowed).toBe(false);
    expect(decideSetupAccess({ ownerId: "o1", sessionUserId: "o1", sessionRole: "owner" }))
      .toEqual({ allowed: false, reason: "setup-closed" });
  });
  it("concurrent setup claims: exactly one wins", async () => {
    const lock = createMemorySetupLock();
    let ownersCreated = 0;
    const attempt = () => withSetupClaim(lock, async () => {
      await new Promise((r) => setTimeout(r, 10));
      ownersCreated += 1;
      return "owner-created";
    });
    const results = await Promise.all([attempt(), attempt(), attempt()]);
    expect(results.filter((r) => r.claimed)).toHaveLength(1);
    expect(ownersCreated).toBe(1);
  });
  it("claim is released after failure so setup can be retried", async () => {
    const lock = createMemorySetupLock();
    await expect(withSetupClaim(lock, async () => { throw new Error("boom"); })).rejects.toThrow("boom");
    const retry = await withSetupClaim(lock, async () => "ok");
    expect(retry).toEqual({ claimed: true, value: "ok" });
  });
});

describe("EcoMate-synced stock", () => {
  it("in-stock status is sellable without quantity", () => {
    const synced = { id: "v", size: null, colour: null, stockQty: 0, stockStatus: "in_stock" };
    expect(variantInStock(synced)).toBe(true);
    expect(maxBuyQty(synced)).toBe(99);
    expect(variantInStock({ ...synced, stockStatus: "out_of_stock", stockQty: 5 })).toBe(false);
    expect(maxBuyQty({ ...synced, stockQty: 3 })).toBe(3);
  });
});
