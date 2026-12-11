/**
 * Production migration runner — uses only runtime dependencies
 * (drizzle-orm + mysql2), so it works on shared hosting where
 * devDependencies (drizzle-kit) may not be installed.
 *
 * Usage:  DATABASE_URL=mysql://... node scripts/migrate.mjs
 *     or: npm run db:migrate:prod
 */
import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import mysql from "mysql2/promise";
import { fileURLToPath } from "node:url";
import path from "node:path";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error(
    "DATABASE_URL is not set. Set it in .env.local or your hosting panel, then run again.",
  );
  process.exit(1);
}

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "src",
  "server",
  "db",
  "migrations",
);

const connection = await mysql.createConnection({ uri: url });
try {
  const db = drizzle(connection);
  await migrate(db, { migrationsFolder });
  console.log("Migrations applied successfully.");
} catch (err) {
  console.error("Migration failed:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await connection.end();
}
