import { timingSafeEqual } from "node:crypto";
import { drainOutbox } from "@/bridge/outbound";
import { pruneRetention } from "@/server/retention";
import { getDb, isDbConfigured } from "@/server/db";
import { sql } from "drizzle-orm";
import { rateLimit, clientIp, tooManyRequests } from "@/server/rate-limit";
export const dynamic = "force-dynamic";

/**
 * Protected cron endpoint: shared-hosting cron / VPS cron / Cloudflare Cron
 * Triggers call this with `Authorization: Bearer <CRON_SECRET>`.
 * Header-only (secrets in URLs leak into logs), timing-safe compare,
 * fail-closed when CRON_SECRET is unset.
 */
async function handle(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const ok =
    Boolean(secret) &&
    given.length === secret!.length &&
    timingSafeEqual(Buffer.from(given), Buffer.from(secret!));
  if (!ok) {
    // Failed cron auth is rate-limited (secret brute-force guard).
    if (!rateLimit("cron-auth-fail", clientIp(req), 30, 60_000)) return tooManyRequests();
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const drained = await drainOutbox();
  const pruned = await pruneRetention().catch(() => ({}));
  if (isDbConfigured()) {
    await getDb().execute(sql`INSERT INTO settings (\`key\`, value, updated_at)
      VALUES ('cron_last_run', ${JSON.stringify(new Date().toISOString())}, ${new Date()})
      ON DUPLICATE KEY UPDATE value=VALUES(value), updated_at=VALUES(updated_at)`).catch(() => {});
  }
  return Response.json({ ...drained, pruned });
}
export const GET = handle;
export const POST = handle;
