import { sql } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/server/db";

export const dynamic = "force-dynamic";

/**
 * Health check for hosting panels / uptime monitors.
 * Returns 200 when the app and database answer, 503 otherwise.
 * Never includes secrets or connection details.
 */
export async function GET() {
  const started = Date.now();
  let database: "ok" | "unconfigured" | "error" = "unconfigured";
  if (isDbConfigured()) {
    try {
      await getDb().execute(sql`SELECT 1`);
      database = "ok";
    } catch {
      database = "error";
    }
  }
  const ok = database === "ok";
  return Response.json(
    {
      status: ok ? "ok" : "degraded",
      database,
      uptimeSeconds: Math.round(process.uptime()),
      responseMs: Date.now() - started,
    },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
