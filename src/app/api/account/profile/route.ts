import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/server/db";
import { customers } from "@/server/db/schema";
import { getSession } from "@/server/auth/session";
import { isValidBdPhone, normalizePhone } from "@/lib/phone";
import { BodyTooLargeError, bodyTooLarge, forbiddenOrigin, originAllowed, readJsonCapped } from "@/server/http";

export const dynamic = "force-dynamic";

/**
 * Customer profile phone. Better Auth's user row has no phone column, so
 * the phone lives on the `customers` row linked by user_id (the same row
 * checkout prefill reads). Name stays in Better Auth (updateUser client).
 * A phone already attached to another customer record is never silently
 * claimed — that would link someone else's order history by typing a number.
 */
export async function GET() {
  const session = await getSession().catch(() => null);
  if (!session?.user) return Response.json({ error: "Sign in required" }, { status: 401 });
  if (!isDbConfigured()) return Response.json({ phone: null });
  const rows = await getDb().select({ phone: customers.phone }).from(customers)
    .where(eq(customers.userId, session.user.id)).limit(1);
  return Response.json(
    { phone: rows[0]?.phone ?? null },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function PATCH(req: Request) {
  if (!originAllowed(req)) return forbiddenOrigin();
  const session = await getSession().catch(() => null);
  if (!session?.user) return Response.json({ error: "Sign in required" }, { status: 401 });
  if (!isDbConfigured()) return Response.json({ error: "Store is not set up yet" }, { status: 503 });
  let body: Record<string, unknown> | null;
  try {
    body = await readJsonCapped(req);
  } catch (e) {
    if (e instanceof BodyTooLargeError) return bodyTooLarge();
    body = null;
  }
  const rawPhone = typeof body?.phone === "string" ? body.phone.trim() : "";
  if (!isValidBdPhone(rawPhone)) {
    return Response.json(
      { error: "Enter a valid Bangladeshi mobile number (01XXXXXXXXX)" },
      { status: 400 },
    );
  }
  const phone = normalizePhone(rawPhone);
  const db = getDb();
  const byPhone = await db.select({ id: customers.id, userId: customers.userId })
    .from(customers).where(eq(customers.phone, phone)).limit(1);
  if (byPhone.length && byPhone[0]?.userId !== session.user.id) {
    return Response.json(
      { error: "This number is already in use. Contact us if it is yours and you need it linked." },
      { status: 409 },
    );
  }
  const mine = await db.select({ id: customers.id }).from(customers)
    .where(eq(customers.userId, session.user.id)).limit(1);
  const now = new Date();
  try {
  if (mine.length) {
    await db.update(customers)
      .set({ phone, name: session.user.name, email: session.user.email, updatedAt: now })
      .where(eq(customers.id, mine[0]!.id));
  } else if (!byPhone.length) {
    await db.insert(customers).values({
      id: randomUUID(), userId: session.user.id, name: session.user.name,
      phone, email: session.user.email, createdAt: now, updatedAt: now,
    });
  }
  // byPhone is already this user's row: nothing to change.
  } catch (e) {
    // Concurrent claim of the same number: unique phone/user constraint.
    if ((e as { code?: string })?.code === "ER_DUP_ENTRY") {
      return Response.json(
        { error: "This number is already in use. Contact us if it is yours and you need it linked." },
        { status: 409 },
      );
    }
    throw e;
  }
  return Response.json({ ok: true, phone });
}
