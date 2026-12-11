import { describe, expect, it, beforeEach, afterEach } from "vitest";
import path from "node:path";
import {
  migrationCandidates,
  resolveMigrationsFolder,
  ensureMigrated,
  getSetupState,
  resetMigrationStateForTests,
} from "@/server/db/migrate";

describe("migration folder resolution", () => {
  it("prefers explicit env dir, then source tree, then standalone copy", () => {
    const c = migrationCandidates("/app", "/custom/migrations");
    expect(c[0]).toBe("/custom/migrations");
    expect(c[1]).toBe(path.join("/app", "src", "server", "db", "migrations"));
    expect(c[2]).toBe(path.join("/app", ".next", "standalone", "src", "server", "db", "migrations"));
  });
  it("dedupes and drops empty env dir", () => {
    const c = migrationCandidates("/app", undefined);
    expect(c).toHaveLength(2);
  });
  it("resolves first candidate containing meta/_journal.json", () => {
    const exists = (p: string) => p.includes(".next");
    expect(resolveMigrationsFolder(migrationCandidates("/app"), exists)).toBe(
      path.join("/app", ".next", "standalone", "src", "server", "db", "migrations"),
    );
  });
  it("returns null when no candidate has a journal", () => {
    expect(resolveMigrationsFolder(migrationCandidates("/app"), () => false)).toBeNull();
  });
  it("resolves the real bundled migrations from the repo root", () => {
    expect(resolveMigrationsFolder(migrationCandidates(process.cwd()))).toBe(
      path.join(process.cwd(), "src", "server", "db", "migrations"),
    );
  });
});

describe("setup guard without database", () => {
  const saved = process.env.DATABASE_URL;
  beforeEach(() => { delete process.env.DATABASE_URL; resetMigrationStateForTests(); });
  afterEach(() => {
    if (saved) process.env.DATABASE_URL = saved; else delete process.env.DATABASE_URL;
    resetMigrationStateForTests();
  });
  it("ensureMigrated reports unconfigured instead of throwing", async () => {
    const r = await ensureMigrated();
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/not configured/i);
  });
  it("getSetupState is unconfigured (storefront fallback, no 500)", async () => {
    expect((await getSetupState()).state).toBe("unconfigured");
  });
});

describe("setup guard with unreachable database", () => {
  const saved = process.env.DATABASE_URL;
  beforeEach(() => {
    // Port 1 on loopback: connection refused immediately, no real DB needed.
    process.env.DATABASE_URL = "mysql://user:pass@127.0.0.1:1/db";
    resetMigrationStateForTests();
  });
  afterEach(() => {
    if (saved) process.env.DATABASE_URL = saved; else delete process.env.DATABASE_URL;
    resetMigrationStateForTests();
  });
  it("migration failure is a clean error, never a throw, no URL leaked", async () => {
    const r = await ensureMigrated();
    expect(r.ok).toBe(false);
    expect(r.error).not.toContain("127.0.0.1");
    expect(r.error).not.toContain("pass");
  });
  it("failure cooldown blocks immediate retry hammering", async () => {
    await ensureMigrated();
    const second = await ensureMigrated(Date.now());
    expect(second.ok).toBe(false);
    expect(second.error).toMatch(/recently/i);
  });
  it("getSetupState reports error state for the setup screen", async () => {
    const s = await getSetupState();
    expect(s.state).toBe("error");
    expect(s.error).toBeTruthy();
  });
});
