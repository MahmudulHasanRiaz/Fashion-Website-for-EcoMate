import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { AdminShell } from "@/components/admin/AdminShell";
import { getDb, isDbConfigured } from "@/server/db";
export const dynamic = "force-dynamic";
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!isDbConfigured()) redirect("/setup");
  const [rows] = await getDb().execute(sql`SELECT id FROM user WHERE role = 'owner' LIMIT 1`);
  if ((rows as unknown as unknown[]).length === 0) redirect("/setup");
  const { requireStaff } = await import("@/server/auth/session");
  const staff = await requireStaff().catch(() => null);
  if (!staff) redirect("/admin/login");
  return <AdminShell>{children}</AdminShell>;
}
