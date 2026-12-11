import { and, count, desc, eq, gte, like, lte, or } from "drizzle-orm";
import { formatDhakaDateTime } from "@/lib/date";
import { getDb } from "@/server/db";
import { adminAuditLog } from "@/server/db/schema";
import { requireStaffPage } from "@/server/auth/session";
import { ADMIN_PER_PAGE, clampPage, parsePage } from "@/lib/admin-list";
import { AdminEmptyState, Card, Field, PageHeader, SubmitButton, filterBarCls, filterFieldCls, filterSearchCls, inputCls, selectCls } from "@/components/admin/ui";
import { ClearFilters, Pagination, ResultsSummary } from "@/components/admin/list-ui";
import { escapeLikePattern } from "@/lib/validate";
export const dynamic = "force-dynamic";
export const metadata = { title: "Audit log" };
/** Owner-only admin audit log (audit M7): who changed gateways, coupons,
 *  payment verdicts, staff, settings and bridge secrets. */
export default async function AuditPage({ searchParams }: {
  searchParams: Promise<{ page?: string; q?: string; action?: string; actor?: string; from?: string; to?: string }>;
}) {
  await requireStaffPage("owner");
  const sp = await searchParams;
  const db = getDb();
  let rows: (typeof adminAuditLog.$inferSelect)[] = [];
  let total = 0;
  let unavailable = false;
  const q = sp.q ?? "", action = sp.action ?? "", actor = sp.actor ?? "";
  const from = sp.from ? new Date(`${sp.from}T00:00:00+06:00`) : null;
  const to = sp.to ? new Date(`${sp.to}T23:59:59+06:00`) : null;
  const conds = [
    q ? or(like(adminAuditLog.action, `%${escapeLikePattern(q)}%`), like(adminAuditLog.target, `%${escapeLikePattern(q)}%`),
      like(adminAuditLog.detail, `%${escapeLikePattern(q)}%`), like(adminAuditLog.actorEmail, `%${escapeLikePattern(q)}%`)) : undefined,
    action ? eq(adminAuditLog.action, action) : undefined,
    actor ? like(adminAuditLog.actorEmail, `%${escapeLikePattern(actor)}%`) : undefined,
    from && !Number.isNaN(from.getTime()) ? gte(adminAuditLog.createdAt, from) : undefined,
    to && !Number.isNaN(to.getTime()) ? lte(adminAuditLog.createdAt, to) : undefined,
  ].filter(Boolean);
  const where = conds.length ? and(...conds) : undefined;
  let actions: string[] = [];
  try {
    const [totalRows, actionRows] = await Promise.all([
      db.select({ c: count() }).from(adminAuditLog).where(where),
      db.selectDistinct({ action: adminAuditLog.action }).from(adminAuditLog).limit(100),
    ]);
    actions = actionRows.map((r) => r.action).sort();
    total = totalRows[0]?.c ?? 0;
    const page = clampPage(parsePage(sp.page), total);
    rows = await db.select().from(adminAuditLog).where(where)
      .orderBy(desc(adminAuditLog.id)).limit(ADMIN_PER_PAGE).offset((page - 1) * ADMIN_PER_PAGE);
  } catch {
    unavailable = true;
  }
  const page = clampPage(parsePage(sp.page), total);
  if (unavailable) {
    return (
      <div>
        <PageHeader title="Audit log" />
        <AdminEmptyState title="Audit log unavailable"
          body="The audit table is created by the latest database migration — reload after the update finishes migrating." />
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
      <form className={filterBarCls} role="search">
        <Field label="Search" className={filterSearchCls}>
          <input name="q" defaultValue={q} placeholder="Action, entity, detail or user" className={inputCls} />
        </Field>
        <Field label="Action" className={filterFieldCls}>
          <select name="action" defaultValue={action} className={selectCls}>
            <option value="">All actions</option>
            {actions.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </Field>
        <Field label="User" className={filterFieldCls}>
          <input name="actor" defaultValue={actor} placeholder="Email contains" className={inputCls} />
        </Field>
        <Field label="From"><input type="date" name="from" defaultValue={sp.from ?? ""} className={inputCls} /></Field>
        <Field label="To"><input type="date" name="to" defaultValue={sp.to ?? ""} className={inputCls} /></Field>
        <SubmitButton admin variant="outline">Filter</SubmitButton>
      </form>
      <div className="mb-2 flex items-center justify-between gap-2">
        <ResultsSummary page={page} total={total} noun="entries" />
        <ClearFilters href="/admin/audit" active={Boolean(q || action || actor || sp.from || sp.to)} />
      </div>
      {rows.length === 0 ? (
        (q || action || actor || sp.from || sp.to) ? (
          <AdminEmptyState title="No audit entries match" body="Try a different search, or clear the filters to see every entry."
            actionHref="/admin/audit" actionLabel="Clear filters" />
        ) : (
          <AdminEmptyState title="No audit entries yet"
            body="Sensitive admin actions — settings, payment verification, coupons, staff and bridge changes — will be recorded here as they happen." />
        )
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
                  {formatDhakaDateTime(r.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Pagination basePath="/admin/audit" params={{ q, action, actor, from: sp.from ?? "", to: sp.to ?? "" }} page={page} total={total} label="Audit pages" />
    </div>
  );
}
