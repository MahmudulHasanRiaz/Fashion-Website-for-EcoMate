import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { poolOptions } from "@/server/db";
import { isLocalRaster, srcSetFor } from "@/lib/image";
import { OUTBOX_BUDGET_MS, OUTBOX_CONCURRENCY } from "@/bridge/outbound";
import { SITEMAP_LIMIT } from "@/server/content/queries";

const read = (f: string) => readFileSync(path.join(process.cwd(), f), "utf8");

describe("DB pool env (Phase 4)", () => {
  it("defaults and clamps", () => {
    expect(poolOptions({}).connectionLimit).toBe(10);
    expect(poolOptions({ DB_POOL_LIMIT: "5" }).connectionLimit).toBe(5);
    expect(poolOptions({ DB_POOL_LIMIT: "9999" }).connectionLimit).toBe(50);
    expect(poolOptions({ DB_POOL_LIMIT: "junk" }).connectionLimit).toBe(10);
    expect(poolOptions({ DB_CONNECT_TIMEOUT_MS: "1" }).connectTimeout).toBe(1000);
  });
});

describe("image srcset decision (Phase 4)", () => {
  it("local raster uploads get optimizer srcset", () => {
    expect(isLocalRaster("/uploads/a.jpg")).toBe(true);
    expect(srcSetFor("/uploads/a.jpg", [320, 640])).toContain("/_next/image?url=%2Fuploads%2Fa.jpg&w=320");
  });
  it("external and SVG URLs are never proxied", () => {
    expect(srcSetFor("https://cdn.example.com/a.jpg")).toBeUndefined();
    expect(srcSetFor("/demo/a.svg")).toBeUndefined();
    expect(srcSetFor("")).toBeUndefined();
  });
});

describe("migration 0010 indexes match schema (Phase 4)", () => {
  it("every 0010 index is declared in schema.ts and journalled", () => {
    const sql = read("src/server/db/migrations/0010_phase4-indexes.sql");
    const schema = read("src/server/db/schema.ts");
    const names = [...sql.matchAll(/CREATE INDEX `([a-z_]+)`/g)].map((m) => m[1]);
    expect(names.length).toBeGreaterThanOrEqual(15);
    for (const n of names) expect(schema, n).toContain(`"${n}"`);
    const journal = JSON.parse(read("src/server/db/migrations/meta/_journal.json"));
    expect(journal.entries.map((e: { tag: string }) => e.tag)).toContain("0010_phase4-indexes");
  });
});

describe("outbox + sitemap bounds (Phase 4)", () => {
  it("concurrency and budget are bounded", () => {
    expect(OUTBOX_CONCURRENCY).toBeGreaterThanOrEqual(2);
    expect(OUTBOX_CONCURRENCY).toBeLessThanOrEqual(8);
    expect(OUTBOX_BUDGET_MS).toBeLessThanOrEqual(60_000);
    expect(SITEMAP_LIMIT).toBeLessThan(50_000);
  });
  it("reports aggregate in SQL, not by loading all rows", () => {
    const reports = read("src/app/admin/(panel)/reports/page.tsx");
    expect(reports).toContain("GROUP BY oi.sku");
    expect(reports).not.toContain("db.select().from(orderItems)");
    expect(reports).not.toContain("db.select().from(products)");
  });
  it("PDP view count is page-only, metadata shares the memoised fetch", () => {
    const queries = read("src/server/catalog/queries.ts");
    expect(queries).toContain("export const getProduct = cache(");
    expect(queries).toContain("recordProductView");
  });
  it("service worker never caches private surfaces or non-ok responses", () => {
    const sw = read("public/sw.js");
    expect(sw).toContain("res.ok");
    expect(sw).toContain('"/checkout"');
    expect(sw).not.toContain('addAll(["/"])');
  });
});
