import { rateLimit, clientIp, tooManyRequests } from "@/server/rate-limit";
import { sql } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/server/db";
import { ensureMigrated, getSetupState } from "@/server/db/migrate";
import { getAuth } from "@/server/auth/auth";
import { saveSetting } from "@/server/settings/load";
export const dynamic = "force-dynamic";
export async function GET() {
  // Auto-migrates on first run (shared hosting has no terminal), so a fresh
  // deploy with only env vars set reaches the setup form directly.
  const { state, error } = await getSetupState();
  if (state === "unconfigured") return Response.json({ configured: false, needsSetup: false });
  if (state === "error")
    return Response.json({ configured: true, needsSetup: false, error }, { status: 503 });
  return Response.json({ configured: true, needsSetup: state === "needs-setup" });
}
export async function POST(req: Request) {
  if (!rateLimit("setup", clientIp(req), 5, 600_000)) return tooManyRequests();
  if (!isDbConfigured()) return Response.json({ error: "Database is not configured" }, { status: 503 });
  const migration = await ensureMigrated();
  if (!migration.ok)
    return Response.json({ error: migration.error ?? "Database migration failed" }, { status: 503 });
  const { state } = await getSetupState();
  if (state === "ready") return Response.json({ error: "Setup is already complete" }, { status: 409 });
  if (state === "error")
    return Response.json({ error: "Could not check setup state. Reload in a moment." }, { status: 503 });
  // Optional one-time setup token (set SETUP_TOKEN in env before first deploy
  // so a stranger cannot claim a fresh install; remove it after setup).
  const setupToken = process.env.SETUP_TOKEN;
  if (setupToken && req.headers.get("x-setup-token") !== setupToken)
    return Response.json({ error: "Setup token required" }, { status: 401 });
  const { storeName, name, email, password, includeDemo } = await req.json().catch(() => ({}));
  if (!storeName?.trim() || !name?.trim() || !email?.trim() || !password || password.length < 8)
    return Response.json({ error: "Please fill in all fields (password at least 8 characters)" }, { status: 400 });
  const res = await getAuth().api.signUpEmail({ body: { name: name.trim(), email: email.trim(), password } });
  if (!res?.user?.id) return Response.json({ error: "Could not create the owner account" }, { status: 400 });
  await getDb().execute(sql`UPDATE user SET role = 'owner' WHERE id = ${res.user.id}`);
  await saveSetting("store_name", storeName.trim());
  // Optional demo catalogue (setup wizard checkbox). A seed failure must not
  // fail setup itself — the owner can add demo data later from admin.
  let demo: string | undefined;
  if (includeDemo) {
    try {
      const { seedDemoData } = await import("@/server/demo/seed-demo");
      demo = (await seedDemoData()).status;
    } catch {
      demo = "failed";
    }
  }
  return Response.json({ ok: true, demo });
}
