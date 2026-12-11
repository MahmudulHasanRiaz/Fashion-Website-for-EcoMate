import { requireStaff } from "@/server/auth/session";
import { manualOrderWarnings, searchManualVariants } from "@/server/orders/manual";
import { BodyTooLargeError, bodyTooLarge, forbiddenOrigin, originAllowed, readJsonCapped } from "@/server/http";
export const dynamic = "force-dynamic";

/**
 * Manual-order form helpers. Manager+ only (role matrix: staff see masked
 * PII and only transition orders, so taking a phone order — which needs
 * the full name/phone/address — is manager work).
 * GET ?q=  -> variant search hits
 * POST {phone, items} -> blocked / duplicate / repeat-customer warnings
 */
async function guard() {
  return requireStaff("manager").catch(() => null);
}

export async function GET(req: Request) {
  if (!(await guard())) return Response.json({ error: "Forbidden" }, { status: 403 });
  const q = new URL(req.url).searchParams.get("q") ?? "";
  const hits = await searchManualVariants(q);
  return Response.json({ hits }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  if (!originAllowed(req)) return forbiddenOrigin();
  if (!(await guard())) return Response.json({ error: "Forbidden" }, { status: 403 });
  let body: { phone?: unknown; items?: unknown };
  try {
    body = (await readJsonCapped(req)) ?? {};
  } catch (e) {
    if (e instanceof BodyTooLargeError) return bodyTooLarge();
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }
  const items = Array.isArray(body.items)
    ? body.items.filter((i): i is { variantId: string; qty: number } =>
        Boolean(i) && typeof (i as { variantId?: unknown }).variantId === "string"
        && Number.isInteger((i as { qty?: unknown }).qty)).slice(0, 50)
    : [];
  const warnings = await manualOrderWarnings(String(body.phone ?? ""), items);
  return Response.json(warnings, { headers: { "Cache-Control": "no-store" } });
}
