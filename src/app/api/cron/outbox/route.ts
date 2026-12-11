import { timingSafeEqual } from "node:crypto";
import { drainOutbox } from "@/bridge/outbound";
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
  if (!ok) return Response.json({ error: "unauthorized" }, { status: 401 });
  return Response.json(await drainOutbox());
}
export const GET = handle;
export const POST = handle;
