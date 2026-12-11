import { sql } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/server/db";
import { logEvent } from "@/server/http";

/**
 * Retention pruning (audit O7): growth tables must not fill a small
 * shared-hosting DB. Run from the cron endpoint (every minute is fine —
 * each delete is indexed/bounded; failures are logged, never fatal).
 * Windows: bridge logs 90d, inbound deliveries 30d (replay window is
 * 5 min), sent outbox 30d, dead outbox 180d, expired sessions/verifications
 * immediately, checkout-lead PII: open/synced (incomplete) leads deleted
 * after 30d untouched, converted/expired after 90d, audit log 365d,
 * expired rate-limit windows after 1d.
 */
export const RETENTION_DAYS = {
  bridgeLogs: 90, bridgeDeliveries: 30, outboxSent: 30, outboxDead: 180,
  leadsOpen: 30, leadsClosed: 90, auditLog: 365,
} as const;

const daysAgo = (d: number) => new Date(Date.now() - d * 864e5);

export async function pruneRetention(): Promise<Record<string, number>> {
  const result: Record<string, number> = {};
  if (!isDbConfigured()) return result;
  const db = getDb();
  const jobs: [string, ReturnType<typeof sql>][] = [
    ["bridgeLogs", sql`DELETE FROM bridge_logs WHERE created_at < ${daysAgo(RETENTION_DAYS.bridgeLogs)} LIMIT 5000`],
    ["bridgeDeliveries", sql`DELETE FROM bridge_deliveries WHERE received_at < ${daysAgo(RETENTION_DAYS.bridgeDeliveries)} LIMIT 5000`],
    ["outboxSent", sql`DELETE FROM outbox WHERE status = 'sent' AND updated_at < ${daysAgo(RETENTION_DAYS.outboxSent)} LIMIT 5000`],
    ["outboxDead", sql`DELETE FROM outbox WHERE status = 'dead' AND updated_at < ${daysAgo(RETENTION_DAYS.outboxDead)} LIMIT 5000`],
    ["sessions", sql`DELETE FROM session WHERE expires_at < ${new Date()} LIMIT 5000`],
    ["verifications", sql`DELETE FROM verification WHERE expires_at < ${new Date()} LIMIT 5000`],
    ["leadsOpen", sql`DELETE FROM checkout_leads WHERE status IN ('open','synced') AND updated_at < ${daysAgo(RETENTION_DAYS.leadsOpen)} LIMIT 5000`],
    ["leadsClosed", sql`DELETE FROM checkout_leads WHERE status IN ('converted','expired') AND updated_at < ${daysAgo(RETENTION_DAYS.leadsClosed)} LIMIT 5000`],
    ["rateLimits", sql`DELETE FROM rate_limits WHERE reset_at < ${daysAgo(1)} LIMIT 5000`],
    ["auditLog", sql`DELETE FROM admin_audit_log WHERE created_at < ${daysAgo(RETENTION_DAYS.auditLog)} LIMIT 5000`],
  ];
  for (const [name, query] of jobs) {
    try {
      const [res] = await db.execute(query);
      result[name] = Number((res as unknown as { affectedRows?: number }).affectedRows ?? 0);
    } catch (e) {
      // e.g. audit table pre-migration: log and continue with the rest.
      logEvent("warn", "retention.prune_failed", {
        job: name, message: e instanceof Error ? e.message.slice(0, 160) : "unknown",
      });
      result[name] = 0;
    }
  }
  return result;
}
