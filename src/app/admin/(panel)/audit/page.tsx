import { count, desc } from "drizzle-orm";
import { getDb } from "@/server/db";
import { adminAuditLog } from "@/server/db/schema";
import { requireStaffPage } from "@/server/auth/session";
import { ADMIN_PER_PAGE, clampPage, parsePage } from "@/lib/admin-list";
import { Card, PageHeader } from "@/components/admin/ui";
import { Pagination, ResultsSummary } from "@/components/admin/list-ui";
export const dynamic = "force-dynamic";
export const metadata = { title: "Audit log" };
/** Owner-only admin audit log (audit M7): who changed gateways, coupons,
 *  payment verdicts, staff, settings and bridge secrets. */
export default async function AuditPage({ searchParams }: {
  searchParams: Promise<{ page?: string }>;
}) {
  await requireStaffPage("owner");
  const sp = await searchParams;
  const db = getDb();
  let rows: (typeof adminAuditLog.$inferSelect)[] = [];
  let total = 0;
  let unavailable = false;
  try {
    const totalRows = await db.select({ c: count() }).from(adminAuditLog);
    total = totalRows[0]?.c ?? 0;
    const page = clampPage(parsePage(sp.page), total);
    rows = await db.select().from(adminAuditLog)
      .orderBy(desc(adminAuditLog.id)).limit(ADMIN_PER_PAGE).offset((page - 1) * ADMIN_PER_PAGE);
  } catch {
    unavailable = true;
  }
  const page = clampPage(parsePage(sp.page), total);
  if (unavailable) {
    return (
      <div>
        <PageHeader title="Audit log" />
        <Card><p className="text-sm text-muted-foreground">
          Audit log unavailable: the audit table is created by the latest database migration — reload after the update finishes migrating.
        </p></Card>
      </div>
    );
  }
  return (
    <div>
      <PageHeader title="Audit log" />
      <p className="mb-3 text-sm text-muted-foreground">
        Sensitive admin actions (payment gateways, coupons, payment verification,
        staff, settings, bridge secrets). Kept for 12 months.
      </p>
      <div className="mb-2"><ResultsSummary page={page} total={total} noun="entries" /></div>
      {rows.length === 0 ? (
        <Card><p className="text-sm text-muted-foreground">No audit entries yet. Sensitive actions will be recorded here.</p></Card>
      ) : (
        <Card>
          <ul className="divide-y divide-border text-sm">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap gap-x-3 gap-y-0.5 py-2">
                <span className="font-semibold">{r.action}</span>
                {r.target && <span className="min-w-0 break-words">{r.target}</span>}
                {r.detail && <span className="min-w-0 break-words text-muted-foreground">{r.detail}</span>}
                <span className="min-w-0 truncate text-muted-foreground" title={r.actorEmail ?? undefined}>
                  {r.actorEmail ?? "unknown"} ({r.actorRole ?? "?"})
                  {r.ipAddress ? ` · ${r.ipAddress}` : ""}
                </span>
                <span className="ml-auto shrink-0 text-xs text-muted-foreground tabular-nums">
                  {new Date(r.createdAt).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Pagination basePath="/admin/audit" params={{}} page={page} total={total} label="Audit pages" />
    </div>
  );
}
