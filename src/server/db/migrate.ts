import { existsSync } from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import mysql from "mysql2/promise";
import { getDb, isDbConfigured } from "./index";

/**
 * Auto-migration for shared hosting with no terminal access.
 *
 * First request that needs the schema (setup API, storefront layout) runs
 * the bundled Drizzle migrations once per process. The migrator tracks
 * applied migrations in `__drizzle_migrations`, so re-running is a no-op.
 * Only schema from the bundled migration files is ever applied — this is
 * not a general-purpose SQL endpoint.
 */

export type SetupState = "unconfigured" | "needs-setup" | "ready" | "error";
export interface MigrateResult { ok: boolean; error?: string }

/** Candidate locations, in order: explicit override, source tree (dev /
 *  Hostinger source deploy), standalone output copy. */
export function migrationCandidates(cwd: string, envDir?: string): string[] {
  const list = [
    envDir,
    path.join(cwd, "src", "server", "db", "migrations"),
    path.join(cwd, ".next", "standalone", "src", "server", "db", "migrations"),
  ].filter((p): p is string => Boolean(p));
  return [...new Set(list)];
}

export function resolveMigrationsFolder(
  candidates: string[],
  exists: (p: string) => boolean = existsSync,
): string | null {
  for (const dir of candidates) {
    if (exists(path.join(dir, "meta", "_journal.json"))) return dir;
  }
  return null;
}

let migrated: Promise<MigrateResult> | null = null;
let lastFailureAt = 0;
const FAILURE_COOLDOWN_MS = 30_000;

async function runMigrations(): Promise<MigrateResult> {
  const folder = resolveMigrationsFolder(
    migrationCandidates(process.cwd(), process.env.MIGRATIONS_DIR),
  );
  if (!folder) {
    return { ok: false, error: "Migration files were not found in this deployment." };
  }
  const url = process.env.DATABASE_URL;
  if (!url) return { ok: false, error: "Database is not configured." };
  let connection: mysql.Connection | null = null;
  try {
    connection = await mysql.createConnection({ uri: url, timezone: "Z" });
    // Cross-process advisory lock: two workers / old+new release must never
    // run DDL concurrently. Wait up to 60s for the other process; when it
    // finishes, the migrator below sees its work applied and no-ops.
    const [lockRows] = await connection.query(
      "SELECT GET_LOCK('fashion_store_migrate', 60) AS locked");
    if (Number((lockRows as { locked: number }[])[0]?.locked) !== 1) {
      return {
        ok: false,
        error: "The database is being updated by another process. Wait a minute, then reload.",
      };
    }
    try {
      await migrate(drizzle(connection), { migrationsFolder: folder });
    } finally {
      await connection.query("SELECT RELEASE_LOCK('fashion_store_migrate')").catch(() => {});
    }
    return { ok: true };
  } catch (err) {
    // Message only — never the connection string.
    console.error("Auto-migration failed:", err instanceof Error ? err.message : "unknown error");
    return {
      ok: false,
      error: "Database migration failed. Check DATABASE_URL and that the database user can create tables, then reload. If it keeps failing, follow the migration repair steps in docs/updating.md (restore the pre-update backup, or finish the half-applied migration by hand).",
    };
  } finally {
    await connection?.end().catch(() => {});
  }
}

/** Idempotent + concurrency-safe: one in-flight run per process, success is
 *  cached for the process lifetime, failures retry after a cooldown. */
export function ensureMigrated(now: number = Date.now()): Promise<MigrateResult> {
  if (!isDbConfigured()) return Promise.resolve({ ok: false, error: "Database is not configured." });
  if (migrated) return migrated;
  if (now - lastFailureAt < FAILURE_COOLDOWN_MS && lastFailureAt > 0) {
    return Promise.resolve({
      ok: false,
      error: "Database migration failed recently. Check DATABASE_URL, then reload in a moment.",
    });
  }
  migrated = runMigrations().then((result) => {
    if (!result.ok) {
      lastFailureAt = Date.now();
      migrated = null; // allow retry after cooldown
    }
    return result;
  });
  return migrated;
}

let setupReady = false;

/** Setup state, migrating first when needed. "ready" is cached once true
 *  (owner cannot be un-created), so the storefront pays ~nothing after. */
export async function getSetupState(): Promise<{ state: SetupState; error?: string }> {
  if (!isDbConfigured()) return { state: "unconfigured" };
  if (setupReady) return { state: "ready" };
  const result = await ensureMigrated();
  if (!result.ok) return { state: "error", error: result.error };
  try {
    const [rows] = await getDb().execute(sql`SELECT id FROM user WHERE role = 'owner' LIMIT 1`);
    if ((rows as unknown as unknown[]).length > 0) {
      setupReady = true;
      return { state: "ready" };
    }
    return { state: "needs-setup" };
  } catch (err) {
    console.error("Setup check failed:", err instanceof Error ? err.message : "unknown error");
    return { state: "error", error: "Could not check setup state. Reload in a moment." };
  }
}

/** Called by the setup claim once the owner row exists. */
export function markSetupReady(): void { setupReady = true; }

/** Test hook: forget cached state. */
export function resetMigrationStateForTests(): void {
  migrated = null;
  lastFailureAt = 0;
  setupReady = false;
}
