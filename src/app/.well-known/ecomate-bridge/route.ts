import { handleBridgeRequest } from "@/bridge/handler";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const url = new URL(req.url);
  const r = await handleBridgeRequest("GET", "/.well-known/ecomate-bridge", url.searchParams, req.headers, {}, "");
  return Response.json(r.body, { status: r.status, headers: { "Cache-Control": "no-store" } });
}
