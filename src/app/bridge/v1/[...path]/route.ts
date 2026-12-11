import { handleBridgeRequest } from "@/bridge/handler";
export const dynamic = "force-dynamic";
async function handle(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const url = new URL(req.url);
  let body: Record<string, unknown> = {}; let rawBody = "";
  if (req.method !== "GET") { rawBody = await req.text(); try { body = JSON.parse(rawBody); } catch { body = {}; } }
  const r = await handleBridgeRequest(req.method, `/bridge/v1/${path.join("/")}`, url.searchParams, req.headers, body, rawBody);
  return Response.json(r.body, { status: r.status });
}
export const GET = handle; export const POST = handle; export const PUT = handle; export const DELETE = handle;
