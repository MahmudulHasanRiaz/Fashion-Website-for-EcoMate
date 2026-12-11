import { handleBridgeRequest } from "@/bridge/handler";
import { clientIp, rateLimit, tooManyRequests } from "@/server/rate-limit";
import { BodyTooLargeError, bodyTooLarge, readBodyCapped } from "@/server/http";
export const dynamic = "force-dynamic";
/** Bridge inbound adapter. Body is size-capped BEFORE auth/handler work
 *  (audit M3); failed-auth attempts are rate-limited per IP (audit M4). */
async function handle(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const url = new URL(req.url);
  let body: Record<string, unknown> = {}; let rawBody = "";
  if (req.method !== "GET") {
    try { rawBody = await readBodyCapped(req); }
    catch (e) { if (e instanceof BodyTooLargeError) return bodyTooLarge(); throw e; }
    try { body = JSON.parse(rawBody); } catch { body = {}; }
    if (!body || typeof body !== "object" || Array.isArray(body)) body = {};
  }
  const r = await handleBridgeRequest(req.method, `/bridge/v1/${path.join("/")}`, url.searchParams, req.headers, body, rawBody);
  if (r.status === 401 && !rateLimit("bridge-auth-fail", clientIp(req), 30, 60_000))
    return tooManyRequests();
  return Response.json(r.body, { status: r.status, headers: { "Cache-Control": "no-store" } });
}
export const GET = handle; export const POST = handle; export const PUT = handle; export const DELETE = handle;
