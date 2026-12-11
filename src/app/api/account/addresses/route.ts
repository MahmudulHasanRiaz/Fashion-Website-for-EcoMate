import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/server/db";
import { addresses } from "@/server/db/schema";
import { getSession } from "@/server/auth/session";
import { isValidBdPhone, normalizePhone } from "@/lib/phone";
import { DISTRICTS, canonicalThana } from "@/features/checkout/districts";
import { BodyTooLargeError, bodyTooLarge, forbiddenOrigin, originAllowed, readJsonCapped } from "@/server/http";

export const dynamic = "force-dynamic";

/** Saved addresses for the signed-in customer (session-scoped only).
 *  Full CRUD: POST add, PATCH edit / set-default, DELETE (promotes the
 *  next address to default so checkout prefill never loses its default). */

type Body = Record<string, unknown> | null;

async function readBody(req: Request): Promise<Body | "too-large"> {
  try {
    return await readJsonCapped(req);
  } catch (e) {
    if (e instanceof BodyTooLargeError) return "too-large";
    return null;
  }
}

const str = (body: Body, k: string, max: number) =>
  typeof body?.[k] === "string" ? (body[k] as string).trim().slice(0, max) : "";

interface AddressFields {
  label: string; name: string; phone: string;
  district: string; thana: string | null; addressLine: string;
}
function parseFields(body: Body): AddressFields | { error: string } {
  const name = str(body, "name", 255);
  const phone = str(body, "phone", 32);
  const district = str(body, "district", 128);
  const thana = str(body, "thana", 128);
  const addressLine = str(body, "addressLine", 1000);
  const label = str(body, "label", 64) || "Home";
  if (!name || !addressLine) return { error: "Name and address are required" };
  if (!isValidBdPhone(phone)) return { error: "Enter a valid Bangladeshi mobile number (01XXXXXXXXX)" };
  if (!(DISTRICTS as readonly string[]).includes(district)) return { error: "Please choose your district" };
  const canonical = thana ? canonicalThana(district, thana) : null;
  if (thana && !canonical) return { error: "Please choose a thana / upazila from your district" };
  return { label, name, phone: normalizePhone(phone), district, thana: canonical, addressLine };
}

async function requireUser(req?: Request) {
  if (req && !originAllowed(req)) return { error: forbiddenOrigin() };
  const session = await getSession().catch(() => null);
  if (!session?.user) return { error: Response.json({ error: "Sign in required" }, { status: 401 }) };
  return { userId: session.user.id };
}

export async function GET() {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  if (!isDbConfigured()) return Response.json({ addresses: [] });
  const rows = await getDb().select().from(addresses)
    .where(eq(addresses.userId, auth.userId))
    .orderBy(desc(addresses.isDefault), desc(addresses.updatedAt));
  return Response.json({
    addresses: rows.map((a) => ({
      id: a.id, label: a.label, name: a.name, phone: a.phone,
      district: a.district, thana: a.thana, addressLine: a.addressLine, isDefault: a.isDefault,
      updatedAt: a.updatedAt ? new Date(a.updatedAt).toISOString() : null,
    })),
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  if (!isDbConfigured()) return Response.json({ error: "Store is not set up yet" }, { status: 503 });
  const body = await readBody(req);
  if (body === "too-large") return bodyTooLarge();
  const fields = parseFields(body);
  if ("error" in fields) return Response.json({ error: fields.error }, { status: 400 });
  const db = getDb();
  const existing = await db.select({ id: addresses.id }).from(addresses)
    .where(eq(addresses.userId, auth.userId));
  if (existing.length >= 10) return Response.json({ error: "You can save up to 10 addresses" }, { status: 400 });
  const makeDefault = existing.length === 0 || body?.isDefault === true;
  const now = new Date();
  const id = randomUUID();
  await db.transaction(async (tx) => {
    if (makeDefault && existing.length)
      await tx.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, auth.userId));
    await tx.insert(addresses).values({
      id, userId: auth.userId, ...fields,
      isDefault: makeDefault, createdAt: now, updatedAt: now,
    });
  });
  return Response.json({ ok: true, id });
}

/** PATCH { id, ...fields?, isDefault? } — edit an address and/or make it
 *  the default. Fields are all-or-nothing: omit them for a default-only
 *  change; when any field key is present the full set is validated. */
export async function PATCH(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  if (!isDbConfigured()) return Response.json({ error: "Store is not set up yet" }, { status: 503 });
  const body = await readBody(req);
  if (body === "too-large") return bodyTooLarge();
  const id = str(body, "id", 64);
  if (!id) return Response.json({ error: "Address id required" }, { status: 400 });
  const hasFields = ["label", "name", "phone", "district", "thana", "addressLine"]
    .some((k) => body && k in body);
  let fields: AddressFields | null = null;
  if (hasFields) {
    const parsed = parseFields(body);
    if ("error" in parsed) return Response.json({ error: parsed.error }, { status: 400 });
    fields = parsed;
  }
  const makeDefault = body?.isDefault === true;
  if (!fields && !makeDefault) return Response.json({ error: "Nothing to update" }, { status: 400 });
  const db = getDb();
  const owned = await db.select({ id: addresses.id }).from(addresses)
    .where(and(eq(addresses.id, id), eq(addresses.userId, auth.userId))).limit(1);
  if (!owned.length) return Response.json({ error: "Address not found" }, { status: 404 });
  const now = new Date();
  await db.transaction(async (tx) => {
    if (makeDefault)
      await tx.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, auth.userId));
    await tx.update(addresses)
      .set({ ...(fields ?? {}), ...(makeDefault ? { isDefault: true } : {}), updatedAt: now })
      .where(and(eq(addresses.id, id), eq(addresses.userId, auth.userId)));
  });
  return Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  if (!isDbConfigured()) return Response.json({ error: "Store is not set up yet" }, { status: 503 });
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!id) return Response.json({ error: "Address id required" }, { status: 400 });
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.delete(addresses)
      .where(and(eq(addresses.id, id), eq(addresses.userId, auth.userId)));
    // If the default was just removed, promote the most recent survivor.
    const remaining = await tx.select({ id: addresses.id, isDefault: addresses.isDefault })
      .from(addresses).where(eq(addresses.userId, auth.userId))
      .orderBy(desc(addresses.updatedAt));
    if (remaining.length && !remaining.some((a) => a.isDefault)) {
      await tx.update(addresses).set({ isDefault: true, updatedAt: new Date() })
        .where(and(eq(addresses.id, remaining[0]!.id), eq(addresses.userId, auth.userId)));
    }
  });
  return Response.json({ ok: true });
}
