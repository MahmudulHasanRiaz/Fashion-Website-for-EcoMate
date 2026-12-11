import { rateLimit, clientIp, tooManyRequests } from "@/server/rate-limit";
import { sql } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/server/db";
import { getAuth } from "@/server/auth/auth";
import { saveSetting } from "@/server/settings/load";
export const dynamic = "force-dynamic";
async function ownerExists(): Promise<boolean> {
  const [rows] = await getDb().execute(sql`SELECT id FROM user WHERE role = 'owner' LIMIT 1`);
  return (rows as unknown as unknown[]).length > 0;
}
export async function GET() {
  if (!isDbConfigured()) return Response.json({ configured: false, needsSetup: false });
  return Response.json({ configured: true, needsSetup: !(await ownerExists()) });
}
export async function POST(req: Request) {
  if (!rateLimit("setup", clientIp(req), 5, 600_000)) return tooManyRequests();
  if (!isDbConfigured()) return Response.json({ error: "Database is not configured" }, { status: 503 });
  if (await ownerExists()) return Response.json({ error: "Setup is already complete" }, { status: 409 });
  // Optional one-time setup token (set SETUP_TOKEN in env before first deploy
  // so a stranger cannot claim a fresh install; remove it after setup).
  const setupToken = process.env.SETUP_TOKEN;
  if (setupToken && req.headers.get("x-setup-token") !== setupToken)
    return Response.json({ error: "Setup token required" }, { status: 401 });
  const { storeName, name, email, password } = await req.json().catch(() => ({}));
  if (!storeName?.trim() || !name?.trim() || !email?.trim() || !password || password.length < 8)
    return Response.json({ error: "Please fill in all fields (password at least 8 characters)" }, { status: 400 });
  const res = await getAuth().api.signUpEmail({ body: { name: name.trim(), email: email.trim(), password } });
  if (!res?.user?.id) return Response.json({ error: "Could not create the owner account" }, { status: 400 });
  await getDb().execute(sql`UPDATE user SET role = 'owner' WHERE id = ${res.user.id}`);
  await saveSetting("store_name", storeName.trim());
  return Response.json({ ok: true });
}
