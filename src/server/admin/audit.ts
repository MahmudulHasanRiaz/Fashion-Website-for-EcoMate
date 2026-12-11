import { headers } from "next/headers";
import { sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { deriveClientIp } from "@/server/rate-limit";
import { scrubSecretText } from "@/bridge/crypto";
import { logEvent } from "@/server/http";

/**
 * Admin audit log (audit M7): sensitive actions record actor/action/target.
 * Best-effort — an audit write failure must never break the action itself,
 * but it is logged loudly. Detail is scrubbed + truncated; secret values
 * must never be passed in.
 */
export interface AuditActor { id: string; email?: string | null; role?: string | null }
export async function auditLog(
  actor: AuditActor, action: string, target?: string, detail?: string,
): Promise<void> {
  try {
    const h = await headers().catch(() => null);
    const ip = h ? deriveClientIp(h) : null;
    await getDb().execute(sql`INSERT INTO admin_audit_log
      (actor_id, actor_email, actor_role, action, target, detail, ip_address, created_at)
      VALUES (${actor.id}, ${actor.email ?? null}, ${actor.role ?? null}, ${action.slice(0, 64)},
        ${target?.slice(0, 255) ?? null},
        ${detail ? scrubSecretText(detail).slice(0, 500) : null}, ${ip}, ${new Date()})`);
  } catch (e) {
    logEvent("error", "audit.write_failed", {
      action, message: e instanceof Error ? e.message.slice(0, 200) : "unknown",
    });
  }
}
