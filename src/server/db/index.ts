import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import { schema } from "./schema";

let cached: MySql2Database<typeof schema> | null = null;

/** Lazy DB handle — importing this module never connects (build-safe). */
export function getDb(): MySql2Database<typeof schema> {
  if (cached) return cached;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured");
  const pool = mysql.createPool({ uri: url, connectionLimit: 10, timezone: "Z" }) // all datetimes UTC — outbox due-times must not drift by host TZ;
  cached = drizzle(pool, { schema, mode: "default" });
  return cached;
}
export function isDbConfigured(): boolean { return Boolean(process.env.DATABASE_URL); }
