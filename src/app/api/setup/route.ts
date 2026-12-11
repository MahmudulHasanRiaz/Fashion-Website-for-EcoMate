import { rateLimit, clientIp, tooManyRequests } from "@/server/rate-limit";
import { BodyTooLargeError, bodyTooLarge, forbiddenOrigin, originAllowed, readJsonCapped } from "@/server/http";
import { sql } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/server/db";
import { ensureMigrated, getSetupState, markSetupReady } from "@/server/db/migrate";
import { getAuth } from "@/server/auth/auth";
import { saveSetting } from "@/server/settings/load";
import {
  createMysqlSetupLock, decideSetupAccess, withSetupClaim,
} from "@/server/setup/setup-lock";
export const dynamic = "force-dynamic";

/**
 * Setup hard lock (Boss 2026-12-11): no setup token at all. Before the
 * first owner exists, setup is open; the moment an owner exists it is
 * permanently closed to everyone except a session logged in as an owner.
 * POST runs under an atomic DB claim so concurrent attempts: one wins.
 */
async function ownerId(): Promise<string | null> {
  const [rows] = await getDb().execute(sql`SELECT id FROM user WHERE role = 'owner' LIMIT 1`);
  const row = (rows as unknown as { id: string }[])[0];
  return row ? String(row.id) : null;
}

/** Session identity verified against the DB role (never trust claims alone). */
async function sessionOwner(req: Request): Promise<{ id: string; role: string } | null> {
  try {
    const session = await getAuth().api.getSession({ headers: req.headers });
    if (!session?.user?.id) return null;
    const [rows] = await getDb().execute(
      sql`SELECT id, role FROM user WHERE id = ${session.user.id} LIMIT 1`);
    const row = (rows as unknown as { id: string; role: string }[])[0];
    return row ? { id: String(row.id), role: String(row.role) } : null;
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  // Auto-migrates on first run (shared hosting has no terminal), so a fresh
  // deploy with only env vars set reaches the setup form directly.
  const { state, error } = await getSetupState();
  if (state === "unconfigured") return Response.json({ configured: false, needsSetup: false, setupAllowed: false });
  if (state === "error")
    return Response.json({ configured: true, needsSetup: false, setupAllowed: false, error }, { status: 503 });
  if (state === "needs-setup")
    return Response.json({ configured: true, needsSetup: true, setupAllowed: true });
  // Setup complete: closed, unless logged in as the owner.
  const session = await sessionOwner(req);
  const access = decideSetupAccess({
    ownerId: await ownerId(), sessionUserId: session?.id, sessionRole: session?.role,
  });
  return Response.json({ configured: true, needsSetup: false, setupAllowed: access.allowed });
}

export async function POST(req: Request) {
  if (!originAllowed(req)) return forbiddenOrigin();
  if (!rateLimit("setup", clientIp(req), 5, 600_000)) return tooManyRequests();
  if (!isDbConfigured()) return Response.json({ error: "Database is not configured" }, { status: 503 });
  const migration = await ensureMigrated();
  if (!migration.ok)
    return Response.json({ error: migration.error ?? "Database migration failed" }, { status: 503 });
  let body: Record<string, unknown>;
  try { body = (await readJsonCapped(req)) ?? {}; }
  catch (e) { if (e instanceof BodyTooLargeError) return bodyTooLarge(); body = {}; }
  const { storeName, name, email, password, includeDemo } = body as { storeName?: string; name?: string; email?: string; password?: string; includeDemo?: boolean };
  if (!storeName?.trim() || !name?.trim() || !email?.trim() || !password || password.length < 8)
    return Response.json({ error: "Please fill in all fields (password at least 8 characters)" }, { status: 400 });

  let lock;
  try {
    lock = await createMysqlSetupLock();
  } catch {
    return Response.json({ error: "Could not check setup state. Reload in a moment." }, { status: 503 });
  }
  const result = await withSetupClaim(lock, async () => {
    // Re-check inside the claim: a concurrent winner may have just
    // created the owner. Only that winner (or a logged-in owner) proceeds.
    const existingOwner = await ownerId();
    const session = existingOwner ? await sessionOwner(req) : null;
    const access = decideSetupAccess({
      ownerId: existingOwner, sessionUserId: session?.id, sessionRole: session?.role,
    });
    if (!access.allowed)
      return { status: 409, body: { error: "Setup is already complete and closed. Sign in to admin instead." } };

    const res = await getAuth().api.signUpEmail({
      body: { name: name.trim(), email: email.trim(), password },
    }).catch(() => null);
    if (!res?.user?.id)
      return { status: 400, body: { error: "Could not create the owner account. The email may already be registered." } };
    await getDb().execute(sql`UPDATE user SET role = 'owner' WHERE id = ${res.user.id}`);
    markSetupReady();
    await saveSetting("store_name", storeName.trim());
    // Optional demo catalogue (setup checkbox, default on). A seed failure
    // must not fail setup itself — demo data can be added later from admin.
    let demo: string | undefined;
    if (includeDemo) {
      try {
        const { seedDemoData } = await import("@/server/demo/seed-demo");
        demo = (await seedDemoData()).status;
      } catch {
        demo = "failed";
      }
    }
    return { status: 200, body: { ok: true, demo } };
  });
  if (!result.claimed)
    return Response.json(
      { error: "Setup is already in progress in another request. Wait a moment, then sign in to admin." },
      { status: 409 });
  return Response.json(result.value.body, { status: result.value.status });
}
