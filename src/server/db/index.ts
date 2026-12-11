import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import { schema } from "./schema";

let cached: MySql2Database<typeof schema> | null = null;

/** Env-tunable pool sizing (shared hosting often caps connections low).
 *  Values are clamped so a typo cannot exhaust the database. */
export function poolOptions(env: Record<string, string | undefined> = process.env) {
  const clamp = (v: string | undefined, dflt: number, min: number, max: number) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? Math.min(max, Math.max(min, Math.floor(n))) : dflt;
  };
  return {
    connectionLimit: clamp(env.DB_POOL_LIMIT, 10, 1, 50),
    connectTimeout: clamp(env.DB_CONNECT_TIMEOUT_MS, 10_000, 1_000, 60_000),
    // Bounded queue: fail fast under overload instead of piling up requests
    // until the host kills the process.
    queueLimit: clamp(env.DB_QUEUE_LIMIT, 50, 0, 500),
    idleTimeout: clamp(env.DB_IDLE_TIMEOUT_MS, 60_000, 5_000, 600_000),
  };
}

/** Lazy DB handle — importing this module never connects (build-safe). */
export function getDb(): MySql2Database<typeof schema> {
  if (cached) return cached;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured");
  const pool = mysql.createPool({
    uri: url, timezone: "Z", // all datetimes UTC — outbox due-times must not drift by host TZ
    waitForConnections: true, enableKeepAlive: true, maxIdle: 5,
    ...poolOptions(),
  });
  cached = drizzle(pool, { schema, mode: "default" });
  return cached;
}
export function isDbConfigured(): boolean { return Boolean(process.env.DATABASE_URL); }
