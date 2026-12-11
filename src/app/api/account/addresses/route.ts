import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/server/db";
import { addresses } from "@/server/db/schema";
import { getSession } from "@/server/auth/session";
import { isValidBdPhone, normalizePhone } from "@/lib/phone";
import { DISTRICTS } from "@/features/checkout/districts";
import { BodyTooLargeError, bodyTooLarge, forbiddenOrigin, originAllowed, readJsonCapped } from "@/server/http";

export const dynamic = "force-dynamic";

/** Saved addresses for the signed-in customer (session-scoped only). */
export async function GET() {
  const session = await getSession().catch(() => null);
  if (!session?.user) return Response.json({ error: "Sign in required" }, { status: 401 });
  if (!isDbConfigured()) return Response.json({ addresses: [] });
  const rows = await getDb().select().from(addresses)
    .where(eq(addresses.userId, session.user.id));
  return Response.json({
    addresses: rows.map((a) => ({
      id: a.id, label: a.label, name: a.name, phone: a.phone,
      district: a.district, thana: a.thana, addressLine: a.addressLine, isDefault: a.isDefault,
    })),
  });
}

export async function POST(req: Request) {
  if (!originAllowed(req)) return forbiddenOrigin();
  const session = await getSession().catch(() => null);
  if (!session?.user) return Response.json({ error: "Sign in required" }, { status: 401 });
  if (!isDbConfigured()) return Response.json({ error: "Store is not set up yet" }, { status: 503 });
  let body: Record<string, unknown> | null;
  try { body = await readJsonCapped(req); }
  catch (e) { if (e instanceof BodyTooLargeError) return bodyTooLarge(); body = null; }
  const str = (k: string, max: number) => (typeof body?.[k] === "string" ? (body[k] as string).trim().slice(0, max) : "");
  const name = str("name", 255); const phone = str("phone", 32);
  const district = str("district", 128); const thana = str("thana", 128);
  const addressLine = str("addressLine", 1000); const label = str("label", 64) || "Home";
  if (!name || !addressLine) return Response.json({ error: "Name and address are required" }, { status: 400 });
  if (!isValidBdPhone(phone)) return Response.json({ error: "Enter a valid Bangladeshi mobile number (01XXXXXXXXX)" }, { status: 400 });
  if (!(DISTRICTS as readonly string[]).includes(district)) {
    return Response.json({ error: "Please choose your district" }, { status: 400 });
  }
  const db = getDb();
  const existing = await db.select({ id: addresses.id }).from(addresses)
    .where(eq(addresses.userId, session.user.id));
  if (existing.length >= 10) return Response.json({ error: "You can save up to 10 addresses" }, { status: 400 });
  const now = new Date();
  const id = randomUUID();
  await db.insert(addresses).values({
    id, userId: session.user.id, label, name, phone: normalizePhone(phone),
    district, thana: thana || null, addressLine,
    isDefault: existing.length === 0, createdAt: now, updatedAt: now,
  });
  return Response.json({ ok: true, id });
}

export async function DELETE(req: Request) {
  if (!originAllowed(req)) return forbiddenOrigin();
  const session = await getSession().catch(() => null);
  if (!session?.user) return Response.json({ error: "Sign in required" }, { status: 401 });
  if (!isDbConfigured()) return Response.json({ error: "Store is not set up yet" }, { status: 503 });
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!id) return Response.json({ error: "Address id required" }, { status: 400 });
  await getDb().delete(addresses)
    .where(and(eq(addresses.id, id), eq(addresses.userId, session.user.id)));
  return Response.json({ ok: true });
}
