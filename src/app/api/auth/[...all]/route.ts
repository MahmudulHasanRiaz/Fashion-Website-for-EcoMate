import { getAuth } from "@/server/auth/auth";
import { MAX_BODY_BYTES, bodyTooLarge } from "@/server/http";
export const dynamic = "force-dynamic";
export async function GET(req: Request) { return getAuth().handler(req); }
export async function POST(req: Request) {
  if (Number(req.headers.get("content-length")) > MAX_BODY_BYTES) return bodyTooLarge();
  return getAuth().handler(req);
}
