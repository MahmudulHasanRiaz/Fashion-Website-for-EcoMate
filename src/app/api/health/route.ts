import { sql } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/server/db";
import { APP_VERSION } from "@/server/version";
import { TRUST_PROXY_WARNING, forwardedHeadersUntrusted } from "@/server/rate-limit";
import { checkEnv } from "@/server/env";

export const dynamic = "force-dynamic";

/**
 * Health check for hosting panels / uptime monitors (audit O6).
 * Unauthenticated callers get ONLY the coarse status (+ HTTP code) —
 * version, outbox backlog, cron timing, config warnings and uptime are
 * operational detail for staff sessions only. Timeout-bounded DB probe.
 * Never includes secrets.
 */
async function isStaff(req: Request): Promise<boolean> {
  try {
    const { getAuth, STAFF_ROLES } = await import("@/server/auth/auth");
    const session = await getAuth().api.getSession({ headers: req.headers });
    const role = (session?.user as { role?: string } | undefined)?.role;
    return Boolean(role && (STAFF_ROLES as readonly string[]).includes(role));
  } catch { return false; }
}
export async function GET(req: Request) {
  const started = Date.now();
  let database: "ok" | "unconfigured" | "error" = "unconfigured";
  let outbox: { pending: number; dead: number; oldestPendingAgeSec: number | null } | null = null;
  let lastCronAt: string | null = null;
  let checkoutLastError: unknown = null;
  if (isDbConfigured()) {
    try {
      const probe = (async () => {
        const db = getDb();
        await db.execute(sql`SELECT 1`);
        const [rows] = await db.execute(sql`SELECT
          SUM(status = 'pending') AS pending, SUM(status = 'dead') AS dead,
          MIN(CASE WHEN status = 'pending' THEN created_at END) AS oldest
          FROM outbox`);
        const row = (rows as unknown as Record<string, unknown>[])[0] ?? {};
        const [cronRows] = await db.execute(
          sql`SELECT value FROM settings WHERE \`key\` = 'cron_last_run' LIMIT 1`);
        const cronRow = (cronRows as unknown as Record<string, unknown>[])[0];
        const [errRows] = await db.execute(
          sql`SELECT value FROM settings WHERE \`key\` = 'checkout_last_error' LIMIT 1`);
        const errRow = (errRows as unknown as Record<string, unknown>[])[0];
        return { row, cronRow, errRow };
      })();
      const { row, cronRow, errRow } = await Promise.race([
        probe,
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("health probe timeout")), 3000)),
      ]);
      database = "ok";
      outbox = {
        pending: Number(row.pending ?? 0),
        dead: Number(row.dead ?? 0),
        oldestPendingAgeSec: row.oldest
          ? Math.max(0, Math.round((Date.now() - new Date(row.oldest as string).getTime()) / 1000))
          : null,
      };
      if (errRow?.value) {
        checkoutLastError = typeof errRow.value === "string" ? JSON.parse(errRow.value) : errRow.value;
      }
      if (cronRow?.value) {
        const v = typeof cronRow.value === "string" ? JSON.parse(cronRow.value) : cronRow.value;
        lastCronAt = typeof v === "string" ? v : null;
      }
    } catch {
      database = "error";
    }
  }
  const warnings: string[] = [];
  if (forwardedHeadersUntrusted(req)) warnings.push(TRUST_PROXY_WARNING);
  warnings.push(...checkEnv(process.env).warnings);
  const ok = database === "ok";
  const headers = { "Cache-Control": "no-store" };
  if (!(await isStaff(req)))
    return Response.json({ status: ok ? "ok" : "degraded" },
      { status: ok ? 200 : 503, headers });
  return Response.json(
    {
      status: ok ? "ok" : "degraded",
      version: APP_VERSION,
      database,
      outbox,
      lastCronAt,
      checkoutLastError,
      bridgeHmac: "required-when-signed; unsigned accepted during grace (see manifest)",
      warnings,
      uptimeSeconds: Math.round(process.uptime()),
      responseMs: Date.now() - started,
    },
    { status: ok ? 200 : 503, headers },
  );
}
