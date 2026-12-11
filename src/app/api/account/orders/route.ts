import { sql } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/server/db";
import { getSession } from "@/server/auth/session";
import { createOrderAccessToken } from "@/server/orders/order-access";
export const dynamic = "force-dynamic";
export async function GET() {
  const session = await getSession().catch(() => null);
  if (!session?.user || !isDbConfigured()) return Response.json({ orders: [] }, { status: session ? 200 : 401 });
  const [rows] = await getDb().execute(sql`SELECT number,status,total,phone,created_at FROM orders WHERE user_id = ${session.user.id} ORDER BY created_at DESC LIMIT 50`);
  const orders = (rows as unknown as Record<string, unknown>[]).map((o) => ({
    number: String(o.number), status: String(o.status), total: Number(o.total),
    accessToken: createOrderAccessToken(String(o.number), String(o.phone)),
    createdAt: new Date(String(o.created_at)).toISOString(),
  }));
  return Response.json({ orders }, { headers: { "Cache-Control": "no-store" } });
}
