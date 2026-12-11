import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { getTableName } from "drizzle-orm";
import { schema } from "@/server/db/schema";
import { STORE_CONFIG_KEYS } from "@/server/settings/load";

/**
 * Migration journal guard. The Drizzle migrator only applies migrations
 * whose journal `when` is newer than the last applied one, so a
 * non-monotonic `when` (0013 shipped earlier than 0012) silently skips
 * that migration forever on DBs that applied a later one first.
 */
const MIGRATIONS = path.join(process.cwd(), "src", "server", "db", "migrations");
const journal = JSON.parse(
  readFileSync(path.join(MIGRATIONS, "meta", "_journal.json"), "utf8"),
) as { entries: { idx: number; when: number; tag: string }[] };

describe("migration journal", () => {
  it("idx and tag prefixes are sequential from 0", () => {
    journal.entries.forEach((e, i) => {
      expect(e.idx).toBe(i);
      expect(e.tag.startsWith(`${String(i).padStart(4, "0")}_`)).toBe(true);
    });
  });

  it("when is strictly increasing (no migration can be skipped)", () => {
    for (let i = 1; i < journal.entries.length; i++) {
      expect(journal.entries[i]!.when).toBeGreaterThan(journal.entries[i - 1]!.when);
    }
  });

  it("every entry has its SQL file and snapshot, chain-linked by prevId", () => {
    let prevId = "00000000-0000-0000-0000-000000000000";
    const ids = new Set<string>();
    for (const e of journal.entries) {
      expect(existsSync(path.join(MIGRATIONS, `${e.tag}.sql`))).toBe(true);
      const snapPath = path.join(
        MIGRATIONS, "meta", `${String(e.idx).padStart(4, "0")}_snapshot.json`,
      );
      expect(existsSync(snapPath)).toBe(true);
      const snap = JSON.parse(readFileSync(snapPath, "utf8")) as {
        id: string; prevId: string;
      };
      expect(snap.prevId).toBe(prevId);
      expect(ids.has(snap.id)).toBe(false);
      ids.add(snap.id);
      prevId = snap.id;
    }
  });

  it("latest snapshot tables match the schema.ts exports exactly", () => {
    const last = journal.entries[journal.entries.length - 1]!;
    const snap = JSON.parse(
      readFileSync(
        path.join(MIGRATIONS, "meta", `${String(last.idx).padStart(4, "0")}_snapshot.json`),
        "utf8",
      ),
    ) as { tables: Record<string, unknown> };
    const exported = Object.values(schema).map((t) => getTableName(t)).sort();
    expect(Object.keys(snap.tables).sort()).toEqual(exported);
  });

  it("0017 re-applies the 0013 delivery-ETA columns idempotently", () => {
    const sql = readFileSync(
      path.join(MIGRATIONS, "0017_delivery-eta-reapply.sql"), "utf8",
    );
    for (const col of ["eta_min", "eta_max", "eta_unit", "free_min"]) {
      expect(sql).toContain(`COLUMN_NAME = '${col}'`);
      expect(sql).toContain(`ADD \`${col}\``);
    }
    expect(sql).toContain("information_schema");
  });
});

describe("storefront settings load", () => {
  it("never loads secret-bearing setting rows", () => {
    for (const secret of ["bridge_config", "smtp", "storage", "security"]) {
      expect(STORE_CONFIG_KEYS).not.toContain(secret);
    }
  });
});
