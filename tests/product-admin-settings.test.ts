import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SETTINGS_TABS } from "@/components/admin/settings-nav";

const read = (p: string) => readFileSync(p, "utf8");

describe("admin product management", () => {
  const list = read("src/app/admin/(panel)/products/page.tsx");
  const actions = read("src/server/admin/actions.ts");
  it("list shows explicit create/edit/duplicate/archive/delete", () => {
    for (const label of ["New product", "Edit", "Duplicate", "Archive", "Unarchive"])
      expect(list).toContain(label);
    expect(list).toContain("duplicateProduct");
    expect(list).toContain("setProductStatus");
  });
  it("archived status + cost price are saved, EcoMate products guarded", () => {
    expect(actions).toContain('"archived"');
    expect(actions).toContain("costPrice");
    expect(actions).toContain('existing.source === "ecomate"');
    expect(read("src/components/admin/ProductForm.tsx")).toContain('value="archived"');
    expect(read("src/server/db/migrations/0014_product-cost.sql")).toContain("cost_price");
  });
  it("duplicate becomes a local draft with fresh slug/sku", () => {
    expect(actions).toContain('status: "draft", source: "local", externalId: null');
  });
});

describe("settings consolidation", () => {
  it("all configuration grouped incl. Data, searchable keywords", () => {
    expect(SETTINGS_TABS.map(([t]) => t)).toEqual(
      ["store", "theme", "delivery", "payment", "storage", "email", "data"]);
    for (const [, , keys] of SETTINGS_TABS) expect(keys.length).toBeGreaterThan(5);
  });
  it("demo controls live only in Settings → Data", () => {
    const settings = read("src/app/admin/(panel)/settings/page.tsx");
    expect(settings).toContain("removeDemoData");
    expect(settings).toContain("DemoDataButton");
    expect(settings).toContain("SettingsNav");
    for (const p of ["src/app/admin/(panel)/products/page.tsx", "src/app/admin/(panel)/page.tsx"]) {
      const src = read(p);
      expect(src).not.toContain("removeDemoData");
      expect(src).not.toContain("<DemoDataButton");
    }
  });
});

describe("demo data completeness", () => {
  it("seed covers customers, orders, reviews, size chart; removal covers them", async () => {
    const seed = read("src/server/demo/seed-demo.ts");
    for (const marker of ["DEMO_CUSTOMERS", "DEMO_ORDERS", "DEMO_REVIEWS", "seedDemoPeople", "size_charts"])
      expect(seed).toContain(marker);
    const actions = read("src/server/admin/actions.ts");
    for (const marker of ["t.orders).where(eq(t.orders.isDemo", "t.customers).where(eq(t.customers.isDemo"])
      expect(actions).toContain(marker);
    const { DEMO_CUSTOMERS, DEMO_ORDERS } = await import("@/server/demo/seed-demo");
    expect(DEMO_CUSTOMERS.length).toBeGreaterThanOrEqual(6);
    expect(new Set(DEMO_ORDERS.map((o) => o[4])).size).toBeGreaterThanOrEqual(5);
  });
});

describe("account widget + settings resilience + audit filters", () => {
  it("account in top corner with appearance + sign out, not in More", () => {
    const shell = read("src/components/admin/AdminShell.tsx");
    expect(shell).toContain("Account:");
    expect(shell).toContain('ThemeToggle variant="segmented"');
    expect(shell.match(/Sign out/g)?.length).toBe(1);
    expect(shell).not.toContain("appearanceToggleCls");
  });
  it("settings sources fall back independently", () => {
    const settings = read("src/app/admin/(panel)/settings/page.tsx");
    expect(settings).toContain(".catch(() => [])");
    expect(settings).toContain('driver: "local"');
  });
  it("audit log filterable by search/action/user/date", () => {
    const audit = read("src/app/admin/(panel)/audit/page.tsx");
    for (const marker of ["actorEmail", "selectDistinct", 'name="from"', 'name="action"'])
      expect(audit).toContain(marker);
  });
});
